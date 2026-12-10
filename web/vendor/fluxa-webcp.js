const DEFAULT_SOURCE_FILENAME = "main.cpp";
function formatCompileError(filename, error) {
    return `${filename}:${error.line}:${error.col}: error: ${error.message}`;
}
function formatCompileErrors(errors, filename = DEFAULT_SOURCE_FILENAME) {
    return errors.map((error) => formatCompileError(filename, error)).join("\n");
}
function formatRuntimeError(summary, stack) {
    const lines = [`Runtime Error: ${summary}`];
    for (const frame of stack) {
        lines.push(`  at ${frame.functionName}:${frame.line}`);
    }
    return lines.join("\n");
}
function createCompileErrorInfo(errors, filename = DEFAULT_SOURCE_FILENAME) {
    const first = errors[0] ?? { line: 1, col: 1, message: "unknown compile error" };
    return {
        message: formatCompileErrors(errors, filename),
        summary: first.message,
        line: first.line,
        col: first.col,
        functionName: "<compile>",
        filename,
        stack: [],
    };
}
function toRuntimeErrorInfo(error) {
    return {
        message: formatRuntimeError(error.message, error.stackFrames),
        summary: error.message,
        line: error.line,
        col: null,
        functionName: error.functionName,
        filename: null,
        stack: error.stackFrames,
    };
}

class RuntimeTrap extends Error {
    constructor(message, stackFrames) {
        super(message);
        this.stackFrames =
            stackFrames.length > 0 ? stackFrames : [{ functionName: "<runtime>", line: 1 }];
        const topFrame = this.stackFrames[0];
        this.line = topFrame.line;
        this.functionName = topFrame.functionName;
    }
}
class ReturnSignal {
    constructor(value) {
        this.value = value;
    }
}
class BreakSignal {
}
class ContinueSignal {
}

function uninitializedForType(type) {
    return { kind: "uninitialized", expectedType: type };
}
function sameLocation(left, right) {
    if (left === null || right === null) {
        return left === right;
    }
    if (left.kind !== right.kind) {
        return false;
    }
    switch (left.kind) {
        case "binding":
            return right.kind === "binding" && left.scope === right.scope && left.name === right.name;
        case "array":
            return right.kind === "array" && left.ref === right.ref && left.index === right.index;
        case "object":
            if (right.kind !== "object" || left.objectKind !== right.objectKind) {
                return false;
            }
            if (left.objectKind === "pair") {
                return (right.objectKind === "pair" &&
                    left.member === right.member &&
                    sameLocation(left.parent, right.parent));
            }
            if (left.objectKind === "tuple") {
                return (right.objectKind === "tuple" &&
                    left.index === right.index &&
                    sameLocation(left.parent, right.parent));
            }
            if (left.objectKind === "map") {
                return (right.objectKind === "map" &&
                    left.entryIndex === right.entryIndex &&
                    left.access === right.access &&
                    sameLocation(left.parent, right.parent));
            }
            return false;
        case "string":
            return (right.kind === "string" &&
                left.index === right.index &&
                sameLocation(left.parent, right.parent));
    }
}
function formatDouble(value, format) {
    if (format !== undefined && format.precision !== null) {
        return format.fixed ? value.toFixed(format.precision) : value.toPrecision(format.precision);
    }
    return Number.isInteger(value) ? value.toFixed(1).replace(/\.0$/, "") : value.toString();
}
function stringifyValue(value, format) {
    switch (value.kind) {
        case "int":
            return value.value.toString();
        case "bool":
            return value.value ? "1" : "0";
        case "double":
            return formatDouble(value.value, format);
        case "char":
            return value.value;
        case "string":
            return value.value;
        case "object":
            switch (value.objectKind) {
                case "pair":
                    return `(${stringifyValue(value.first, format)}, ${stringifyValue(value.second, format)})`;
                case "map":
                    return `{${value.entries
                        .map((entry) => `${stringifyValue(entry.key, format)}: ${stringifyValue(entry.value, format)}`)
                        .join(", ")}}`;
                case "tuple":
                    return `(${value.values.map((element) => stringifyValue(element, format)).join(", ")})`;
                case "vector":
                    return "<vector>";
                case "iterator":
                    return "<iterator>";
            }
        case "void":
            return "";
        case "array":
            return "<array>";
        case "pointer":
            return value.target === null ? "nullptr" : "<pointer>";
        case "reference":
            return "<reference>";
        case "uninitialized":
            return "<uninitialized>";
    }
}

function vectorElementType(type) {
    return type.templateArgs[0];
}
function mapKeyType(type) {
    return type.templateArgs[0];
}
function mapValueType(type) {
    return type.templateArgs[1];
}
function pairFirstType(type) {
    return type.templateArgs[0];
}
function pairSecondType(type) {
    return type.templateArgs[1];
}
function tupleElementTypes(type) {
    return type.templateArgs;
}
function iteratorContainerType(type) {
    return type.templateArgs[0];
}

function primitiveType(name) {
    return { kind: "PrimitiveType", name };
}
function arrayType(elementType) {
    return { kind: "ArrayType", elementType };
}
function templateInstanceType(template, templateArgs) {
    return { kind: "TemplateInstanceType", template, templateArgs };
}
function vectorType(elementType) {
    return {
        kind: "TemplateInstanceType",
        template: { kind: "NamedType", name: "vector" },
        templateArgs: [elementType],
    };
}
function pairType(firstType, secondType) {
    return {
        kind: "TemplateInstanceType",
        template: { kind: "NamedType", name: "pair" },
        templateArgs: [firstType, secondType],
    };
}
function tupleType(elementTypes) {
    return {
        kind: "TemplateInstanceType",
        template: { kind: "NamedType", name: "tuple" },
        templateArgs: [...elementTypes],
    };
}
function iteratorType(containerType) {
    return {
        kind: "TemplateInstanceType",
        template: { kind: "NamedType", name: "__iterator" },
        templateArgs: [containerType],
    };
}
function pointerType(pointeeType) {
    return { kind: "PointerType", pointeeType };
}
function referenceType(referredType) {
    return { kind: "ReferenceType", referredType };
}
function isPrimitiveType(type) {
    return type.kind === "PrimitiveType";
}
function isArrayType(type) {
    return type.kind === "ArrayType";
}
function isTemplateInstanceType(type) {
    return type.kind === "TemplateInstanceType";
}
function isVectorType(type) {
    return isTemplateInstanceType(type) && type.template.name === "vector";
}
function isMapType(type) {
    return isTemplateInstanceType(type) && type.template.name === "map";
}
function isPairType(type) {
    return isTemplateInstanceType(type) && type.template.name === "pair";
}
function isTupleType(type) {
    return isTemplateInstanceType(type) && type.template.name === "tuple";
}
function isIteratorType(type) {
    return isTemplateInstanceType(type) && type.template.name === "__iterator";
}
function isPointerType(type) {
    return type.kind === "PointerType";
}
function isReferenceType(type) {
    return type.kind === "ReferenceType";
}
function typeToString(type) {
    switch (type.kind) {
        case "PrimitiveType":
            return type.name;
        case "NamedType":
            return type.name;
        case "ArrayType":
            return `${typeToString(type.elementType)}[]`;
        case "TemplateInstanceType":
            return `${type.template.name}<${type.templateArgs
                .map((templateArg) => typeToString(templateArg))
                .join(", ")}>`;
        case "PointerType":
            return `${typeToString(type.pointeeType)}*`;
        case "ReferenceType":
            return `${typeToString(type.referredType)}&`;
    }
}

const SUPPORTED_TEMPLATE_TYPE_SPECS = {
    vector: { kind: "template_type", name: "vector", arity: 1 },
    map: { kind: "template_type", name: "map", arity: 2 },
    pair: { kind: "template_type", name: "pair", arity: 2 },
    tuple: { kind: "template_type", name: "tuple", arity: -1 },
};
const INTERNAL_TEMPLATE_TYPE_SPECS = {
    __iterator: { kind: "template_type", name: "__iterator", arity: 1, internal: true },
};
const UNSUPPORTED_TEMPLATE_TYPE_SPECS = {
    unordered_map: { kind: "unsupported_template_type", name: "unordered_map" },
    priority_queue: { kind: "unsupported_template_type", name: "priority_queue" },
    set: { kind: "unsupported_template_type", name: "set" },
    unordered_set: { kind: "unsupported_template_type", name: "unordered_set" },
};
const BUILTIN_RANGE_ALGORITHM_SPECS = {
    sort: { kind: "range_algorithm", name: "sort", minArgs: 2, maxArgs: 3 },
    reverse: { kind: "range_algorithm", name: "reverse", minArgs: 2, maxArgs: 2 },
    fill: { kind: "range_algorithm", name: "fill", minArgs: 3, maxArgs: 3 },
};
const BUILTIN_VALUE_FUNCTION_SPECS = {
    abs: { kind: "value_function", name: "abs", minArgs: 1, maxArgs: 1 },
    max: { kind: "value_function", name: "max", minArgs: 2, maxArgs: 2 },
    min: { kind: "value_function", name: "min", minArgs: 2, maxArgs: 2 },
    swap: { kind: "value_function", name: "swap", minArgs: 2, maxArgs: 2 },
};
const BUILTIN_TEMPLATE_FACTORY_SPECS = {
    make_pair: { kind: "template_factory", name: "make_pair", minArgs: 2, maxArgs: 2 },
    make_tuple: {
        kind: "template_factory",
        name: "make_tuple",
        minArgs: 1,
        maxArgs: Number.POSITIVE_INFINITY,
    },
};
const BUILTIN_TEMPLATE_COMPARATOR_SPECS = {
    greater: {
        kind: "template_comparator",
        name: "greater",
        minTypeArgs: 0,
        maxTypeArgs: 1,
        callArgs: 0,
    },
};
function getSupportedTemplateTypeSpec(value) {
    return SUPPORTED_TEMPLATE_TYPE_SPECS[value] ?? null;
}
function getTemplateTypeSpec(value) {
    return (getSupportedTemplateTypeSpec(value) ??
        INTERNAL_TEMPLATE_TYPE_SPECS[value] ??
        null);
}
function getUnsupportedTemplateTypeSpec(value) {
    return UNSUPPORTED_TEMPLATE_TYPE_SPECS[value] ?? null;
}
function getBuiltinRangeAlgorithmSpec(value) {
    return BUILTIN_RANGE_ALGORITHM_SPECS[value] ?? null;
}
function getBuiltinValueFunctionSpec(value) {
    return BUILTIN_VALUE_FUNCTION_SPECS[value] ?? null;
}
function getBuiltinTemplateFactorySpec(value) {
    return BUILTIN_TEMPLATE_FACTORY_SPECS[value] ?? null;
}
function getBuiltinTemplateComparatorSpec(value) {
    return BUILTIN_TEMPLATE_COMPARATOR_SPECS[value] ?? null;
}
function describeBuiltinArity(spec) {
    if (spec.maxArgs === Number.POSITIVE_INFINITY) {
        return `at least ${spec.minArgs.toString()}`;
    }
    if (spec.minArgs === spec.maxArgs) {
        return `exactly ${spec.minArgs.toString()}`;
    }
    return `${spec.minArgs.toString()} or ${spec.maxArgs.toString()}`;
}

function isTypeTemplateArg(arg) {
    return arg.kind === "TypeTemplateArg";
}
function isIntTemplateArg(arg) {
    return arg.kind === "IntTemplateArg";
}
function getSingleTypeTemplateArg(expr) {
    const arg = expr.templateArgs[0];
    return arg !== undefined && isTypeTemplateArg(arg) ? arg.type : null;
}
function getSingleIntTemplateArg(expr) {
    const arg = expr.templateArgs[0];
    return arg !== undefined && isIntTemplateArg(arg) ? arg.value : null;
}
function isTupleGetTemplateCall(expr) {
    return (expr.kind === "TemplateCallExpr" &&
        expr.callee.template === "get" &&
        expr.callee.templateArgs.length === 1 &&
        isIntTemplateArg(expr.callee.templateArgs[0]) &&
        expr.args.length === 1);
}
function isValidBuiltinTemplateComparatorCall(expr) {
    if (expr.kind !== "TemplateCallExpr") {
        return false;
    }
    const spec = getBuiltinTemplateComparatorSpec(expr.callee.template);
    if (spec === null || expr.args.length !== spec.callArgs) {
        return false;
    }
    const argCount = expr.callee.templateArgs.length;
    return argCount >= spec.minTypeArgs && argCount <= spec.maxTypeArgs;
}

function isIntType(type) {
    return (isPrimitiveType(type) &&
        (type.name === "int" || type.name === "long long" || type.name === "char"));
}
function isDoubleType(type) {
    return isPrimitiveType(type) && type.name === "double";
}
function isNumericType(type) {
    return isIntType(type) || isDoubleType(type);
}
function isBoolType(type) {
    return isPrimitiveType(type) && type.name === "bool";
}
function isStringType(type) {
    return isPrimitiveType(type) && type.name === "string";
}
function normalizeIntName(name) {
    return name === "long long" ? "int" : name;
}
function preserveIntLongLong(a, b) {
    if (a !== null && isPrimitiveType(a) && a.name === "long long") {
        return { kind: "PrimitiveType", name: "long long" };
    }
    if (b !== null && isPrimitiveType(b) && b.name === "long long") {
        return { kind: "PrimitiveType", name: "long long" };
    }
    return { kind: "PrimitiveType", name: "int" };
}
function isNullPointerConstantExpr(expr) {
    return ((expr.kind === "Literal" && expr.valueType === "int" && expr.value === 0n) ||
        (expr.kind === "Identifier" && expr.name === "nullptr"));
}
function isNullPointerType(type) {
    return isPrimitiveType(type) && (type.name === "int" || type.name === "long long");
}
function isInputTargetType(type) {
    return isPrimitiveType(type) && type.name !== "void";
}
function containsVoid(type) {
    if (isPrimitiveType(type)) {
        return type.name === "void";
    }
    if (isPointerType(type)) {
        return containsVoid(type.pointeeType);
    }
    if (isReferenceType(type)) {
        return containsVoid(type.referredType);
    }
    if (isTemplateInstanceType(type)) {
        return type.templateArgs.some((templateArg) => containsVoid(templateArg));
    }
    if (isArrayType(type)) {
        return containsVoid(type.elementType);
    }
    return false;
}
function containsReferenceNested(type) {
    if (isReferenceType(type)) {
        return true;
    }
    if (isPointerType(type)) {
        return containsReferenceNested(type.pointeeType);
    }
    if (isTemplateInstanceType(type)) {
        return type.templateArgs.some((templateArg) => containsReferenceNested(templateArg));
    }
    if (isArrayType(type)) {
        return containsReferenceNested(type.elementType);
    }
    return false;
}
function containsReferenceBelowTopLevel(type) {
    if (isReferenceType(type)) {
        return false;
    }
    return containsReferenceNested(type);
}
function baseElementType(type) {
    if (isArrayType(type)) {
        return baseElementType(type.elementType);
    }
    return type;
}
function unwrapReference(type) {
    if (type === null) {
        return null;
    }
    return isReferenceType(type) ? type.referredType : type;
}

function sameType(left, right) {
    if (isPrimitiveType(left) || isPrimitiveType(right)) {
        return (isPrimitiveType(left) &&
            isPrimitiveType(right) &&
            normalizeIntName(left.name) === normalizeIntName(right.name));
    }
    if (isArrayType(left) || isArrayType(right)) {
        return isArrayType(left) && isArrayType(right) && sameType(left.elementType, right.elementType);
    }
    if (isTemplateInstanceType(left) || isTemplateInstanceType(right)) {
        return (isTemplateInstanceType(left) &&
            isTemplateInstanceType(right) &&
            left.template.name === right.template.name &&
            left.templateArgs.length === right.templateArgs.length &&
            left.templateArgs.every((arg, index) => {
                const rightArg = right.templateArgs[index];
                return rightArg !== undefined && sameType(arg, rightArg);
            }));
    }
    if (isPointerType(left) || isPointerType(right)) {
        return (isPointerType(left) && isPointerType(right) && sameType(left.pointeeType, right.pointeeType));
    }
    if (isReferenceType(left) || isReferenceType(right)) {
        return (isReferenceType(left) &&
            isReferenceType(right) &&
            sameType(left.referredType, right.referredType));
    }
    return false;
}
function isAssignable(source, target) {
    if (sameType(source, target)) {
        return true;
    }
    if (isTemplateInstanceType(source) && isTemplateInstanceType(target)) {
        return (source.template.name === target.template.name &&
            source.templateArgs.length === target.templateArgs.length &&
            source.templateArgs.every((templateArg, index) => {
                const targetArg = target.templateArgs[index];
                return targetArg !== undefined && isAssignable(templateArg, targetArg);
            }));
    }
    return (isPrimitiveType(source) &&
        isPrimitiveType(target) &&
        ((source.name === "char" && target.name === "string") ||
            (source.name === "string" && target.name === "char") ||
            ((source.name === "int" || source.name === "long long" || source.name === "char") &&
                (target.name === "int" || target.name === "long long" || target.name === "char")) ||
            ((source.name === "int" || source.name === "long long" || source.name === "char") &&
                target.name === "double") ||
            (source.name === "double" &&
                (target.name === "int" || target.name === "long long" || target.name === "char"))));
}
function isAssignableExpr(expr) {
    return (expr.kind === "Identifier" ||
        expr.kind === "IndexExpr" ||
        expr.kind === "DerefExpr" ||
        expr.kind === "MemberAccessExpr" ||
        isTupleGetTemplateCall(expr));
}
function inferBinaryType(expr, left, right, pushError) {
    if (expr.operator === "+") {
        if (left !== null && right !== null && isPointerType(left) && isIntType(right)) {
            return left;
        }
        if (left !== null && right !== null && isIntType(left) && isPointerType(right)) {
            return right;
        }
    }
    if (expr.operator === "-") {
        if (left !== null && right !== null && isPointerType(left) && isIntType(right)) {
            return left;
        }
        if (left !== null && right !== null && isPointerType(left) && isPointerType(right)) {
            if (!sameType(left, right)) {
                pushError(expr.line, expr.col, "type mismatch in pointer subtraction");
            }
            return { kind: "PrimitiveType", name: "int" };
        }
    }
    if (expr.operator === "&&" || expr.operator === "||") {
        if (left !== null && !(isPrimitiveType(left) && left.name === "bool")) {
            pushError(expr.left.line, expr.left.col, "type mismatch: expected bool");
        }
        if (right !== null && !(isPrimitiveType(right) && right.name === "bool")) {
            pushError(expr.right.line, expr.right.col, "type mismatch: expected bool");
        }
        return { kind: "PrimitiveType", name: "bool" };
    }
    if (expr.operator === "==" ||
        expr.operator === "!=" ||
        expr.operator === "<" ||
        expr.operator === "<=" ||
        expr.operator === ">" ||
        expr.operator === ">=") {
        if ((left !== null && isPointerType(left)) || (right !== null && isPointerType(right))) {
            if (expr.operator !== "==" && expr.operator !== "!=") {
                pushError(expr.line, expr.col, "pointer comparison only supports == and !=");
            }
            if (left !== null &&
                right !== null &&
                !sameType(left, right) &&
                !(isPointerType(left) && isNullPointerType(right)) &&
                !(isPointerType(right) && isNullPointerType(left))) {
                pushError(expr.line, expr.col, "type mismatch in comparison");
            }
            return { kind: "PrimitiveType", name: "bool" };
        }
        if ((left !== null && (isPairType(left) || isTupleType(left))) ||
            (right !== null && (isPairType(right) || isTupleType(right)))) {
            pushError(expr.line, expr.col, "tuple/pair comparison is not supported");
            return { kind: "PrimitiveType", name: "bool" };
        }
        if (left !== null &&
            right !== null &&
            !sameType(left, right) &&
            !(isNumericType(left) && isNumericType(right))) {
            pushError(expr.line, expr.col, "type mismatch in comparison");
        }
        return { kind: "PrimitiveType", name: "bool" };
    }
    if (expr.operator === "+" &&
        left !== null &&
        right !== null &&
        isStringType(left) &&
        isStringType(right)) {
        return { kind: "PrimitiveType", name: "string" };
    }
    if (expr.operator === "%") {
        if (left !== null && !isIntType(left)) {
            pushError(expr.left.line, expr.left.col, "type mismatch: '%' requires integer operands");
        }
        if (right !== null && !isIntType(right)) {
            pushError(expr.right.line, expr.right.col, "type mismatch: '%' requires integer operands");
        }
        return preserveIntLongLong(left, right);
    }
    if (expr.operator === "<<" ||
        expr.operator === ">>" ||
        expr.operator === "&" ||
        expr.operator === "^" ||
        expr.operator === "|") {
        if (left !== null && !isIntType(left)) {
            pushError(expr.left.line, expr.left.col, "type mismatch: expected int");
        }
        if (right !== null && !isIntType(right)) {
            pushError(expr.right.line, expr.right.col, "type mismatch: expected int");
        }
        return preserveIntLongLong(left, right);
    }
    if (left !== null && !isNumericType(left)) {
        pushError(expr.left.line, expr.left.col, "type mismatch: expected numeric");
    }
    if (right !== null && !isNumericType(right)) {
        pushError(expr.right.line, expr.right.col, "type mismatch: expected numeric");
    }
    if (left !== null && isDoubleType(left)) {
        return { kind: "PrimitiveType", name: "double" };
    }
    if (right !== null && isDoubleType(right)) {
        return { kind: "PrimitiveType", name: "double" };
    }
    return preserveIntLongLong(left, right);
}
function resolveConditionalType(thenType, elseType, line, col, pushError) {
    if (thenType === null || elseType === null) {
        return null;
    }
    if (sameType(thenType, elseType)) {
        return thenType;
    }
    if (isTemplateInstanceType(thenType) && isTemplateInstanceType(elseType)) {
        if (thenType.template.name !== elseType.template.name ||
            thenType.templateArgs.length !== elseType.templateArgs.length) {
            pushError(line, col, `incompatible operand types for ?: '${typeToString(thenType)}' and '${typeToString(elseType)}'`);
            return null;
        }
        const resolvedArgs = [];
        for (let i = 0; i < thenType.templateArgs.length; i += 1) {
            const l = thenType.templateArgs[i];
            const r = elseType.templateArgs[i];
            if (l === undefined || r === undefined) {
                return null;
            }
            const resolved = resolveConditionalType(l, r, line, col, pushError);
            if (resolved === null) {
                return null;
            }
            resolvedArgs.push(resolved);
        }
        return {
            kind: "TemplateInstanceType",
            template: thenType.template,
            templateArgs: resolvedArgs,
        };
    }
    if (isPointerType(thenType) && isNullPointerType(elseType)) {
        return thenType;
    }
    if (isPointerType(elseType) && isNullPointerType(thenType)) {
        return elseType;
    }
    if (isNumericType(thenType) && isNumericType(elseType)) {
        if (isDoubleType(thenType) || isDoubleType(elseType)) {
            return { kind: "PrimitiveType", name: "double" };
        }
        return preserveIntLongLong(thenType, elseType);
    }
    if (isAssignable(thenType, elseType) && !isAssignable(elseType, thenType)) {
        return elseType;
    }
    if (isAssignable(elseType, thenType) && !isAssignable(thenType, elseType)) {
        return thenType;
    }
    pushError(line, col, `incompatible operand types for ?: '${typeToString(thenType)}' and '${typeToString(elseType)}'`);
    return null;
}

function substituteTypeNode(type, map) {
    switch (type.kind) {
        case "NamedType":
            return map.get(type.name) ?? type;
        case "PrimitiveType":
            return type;
        case "ArrayType":
            return { ...type, elementType: substituteTypeNode(type.elementType, map) };
        case "PointerType":
            return { ...type, pointeeType: substituteTypeNode(type.pointeeType, map) };
        case "ReferenceType":
            return { ...type, referredType: substituteTypeNode(type.referredType, map) };
        case "TemplateInstanceType":
            return {
                ...type,
                templateArgs: type.templateArgs.map((a) => substituteTypeNode(a, map)),
            };
    }
}
function instantiateFunction(decl, map) {
    return {
        kind: "FunctionDecl",
        returnType: substituteTypeNode(decl.returnType, map),
        name: decl.name,
        params: decl.params.map((p) => substituteParam(p, map)),
        body: substituteBlock(decl.body, map),
        line: decl.line,
        col: decl.col,
        endLine: decl.endLine,
        endCol: decl.endCol,
    };
}
function substituteParam(param, map) {
    return { ...param, type: substituteTypeNode(param.type, map) };
}
function substituteBlock(block, map) {
    return { ...block, statements: block.statements.map((s) => substituteStmt(s, map)) };
}
function substituteStmt(stmt, map) {
    switch (stmt.kind) {
        case "BlockStmt":
            return substituteBlock(stmt, map);
        case "VarDecl":
            return substituteVarDecl(stmt, map);
        case "ArrayDecl":
            return substituteArrayDecl(stmt, map);
        case "DeclGroupStmt":
            return substituteDeclGroup(stmt, map);
        case "RangeForStmt":
            return substituteRangeFor(stmt, map);
        case "IfStmt":
            return substituteIf(stmt, map);
        case "ForStmt":
            return substituteFor(stmt, map);
        case "WhileStmt":
            return substituteWhile(stmt, map);
        case "ReturnStmt":
            return substituteReturn(stmt, map);
        case "ExprStmt":
            return { ...stmt, expression: substituteExpr(stmt.expression, map) };
        case "CoutStmt":
            return { ...stmt, values: stmt.values.map((e) => substituteExpr(e, map)) };
        case "CerrStmt":
            return { ...stmt, values: stmt.values.map((e) => substituteExpr(e, map)) };
        case "CinStmt":
            return {
                ...stmt,
                targets: stmt.targets.map((t) => substituteAssignTarget(t, map)),
                trailingExprs: stmt.trailingExprs.map((e) => substituteExpr(e, map)),
            };
        case "BreakStmt":
        case "ContinueStmt":
            return stmt;
    }
}
function substituteAssignTarget(target, map) {
    switch (target.kind) {
        case "Identifier":
            return target;
        case "IndexExpr":
            return {
                ...target,
                target: substituteExpr(target.target, map),
                index: substituteExpr(target.index, map),
            };
        case "DerefExpr":
            return { ...target, pointer: substituteExpr(target.pointer, map) };
        case "MemberAccessExpr":
            return { ...target, receiver: substituteExpr(target.receiver, map) };
        case "TemplateCallExpr":
            return substituteTemplateCallAsAssignTarget(target, map);
    }
}
function substituteTemplateCallAsAssignTarget(target, map) {
    return {
        ...target,
        callee: {
            ...target.callee,
            templateArgs: target.callee.templateArgs.map((a) => substituteTemplateArg(a, map)),
        },
        args: target.args.map((a) => substituteExpr(a, map)),
    };
}
function substituteExpr(expr, map) {
    switch (expr.kind) {
        case "Literal":
        case "Identifier":
            return expr;
        case "AssignExpr":
            return {
                ...expr,
                target: substituteAssignTarget(expr.target, map),
                value: substituteExpr(expr.value, map),
            };
        case "ConditionalExpr":
            return {
                ...expr,
                condition: substituteExpr(expr.condition, map),
                thenExpr: substituteExpr(expr.thenExpr, map),
                elseExpr: substituteExpr(expr.elseExpr, map),
            };
        case "BinaryExpr":
            return {
                ...expr,
                left: substituteExpr(expr.left, map),
                right: substituteExpr(expr.right, map),
            };
        case "UnaryExpr":
            return { ...expr, operand: substituteExpr(expr.operand, map) };
        case "AddressOfExpr":
            return { ...expr, target: substituteAssignTarget(expr.target, map) };
        case "DerefExpr":
            return { ...expr, pointer: substituteExpr(expr.pointer, map) };
        case "CallExpr":
            return { ...expr, args: expr.args.map((a) => substituteExpr(a, map)) };
        case "TemplateIdExpr":
            return {
                ...expr,
                templateArgs: expr.templateArgs.map((a) => substituteTemplateArg(a, map)),
            };
        case "TemplateCallExpr":
            return {
                ...expr,
                callee: {
                    ...expr.callee,
                    templateArgs: expr.callee.templateArgs.map((a) => substituteTemplateArg(a, map)),
                },
                args: expr.args.map((a) => substituteExpr(a, map)),
            };
        case "MemberAccessExpr":
            return { ...expr, receiver: substituteExpr(expr.receiver, map) };
        case "MethodCallExpr":
            return {
                ...expr,
                receiver: substituteExpr(expr.receiver, map),
                args: expr.args.map((a) => substituteExpr(a, map)),
            };
        case "IndexExpr":
            return {
                ...expr,
                target: substituteExpr(expr.target, map),
                index: substituteExpr(expr.index, map),
            };
        case "CastExpr":
            return { ...expr, operand: substituteExpr(expr.operand, map) };
        case "InitListExpr":
            return { ...expr, elements: expr.elements.map((e) => substituteExpr(e, map)) };
    }
}
function substituteTemplateArg(arg, map) {
    if (arg.kind === "TypeTemplateArg") {
        return { ...arg, type: substituteTypeNode(arg.type, map) };
    }
    return arg;
}
function substituteVarDecl(decl, map) {
    return {
        ...decl,
        type: substituteTypeNode(decl.type, map),
        initializer: decl.initializer !== null ? substituteExpr(decl.initializer, map) : null,
    };
}
function substituteArrayDecl(decl, map) {
    const newType = substituteTypeNode(decl.type, map);
    if (newType.kind !== "ArrayType")
        return decl;
    return {
        ...decl,
        type: newType,
        initializers: decl.initializers.map((e) => substituteExpr(e, map)),
    };
}
function substituteDeclGroup(stmt, map) {
    return {
        ...stmt,
        declarations: stmt.declarations.map((d) => {
            if (d.kind === "VarDecl")
                return substituteVarDecl(d, map);
            return substituteArrayDecl(d, map);
        }),
    };
}
function substituteRangeFor(stmt, map) {
    return {
        ...stmt,
        itemType: stmt.itemType !== null ? substituteTypeNode(stmt.itemType, map) : null,
        source: substituteExpr(stmt.source, map),
        body: substituteBlock(stmt.body, map),
    };
}
function substituteIf(stmt, map) {
    return {
        ...stmt,
        branches: stmt.branches.map((b) => ({
            ...b,
            condition: substituteExpr(b.condition, map),
            thenBlock: substituteBlock(b.thenBlock, map),
        })),
        elseBlock: stmt.elseBlock !== null ? substituteBlock(stmt.elseBlock, map) : null,
    };
}
function substituteFor(stmt, map) {
    return {
        ...stmt,
        init: substituteForInit(stmt.init, map),
        condition: stmt.condition !== null ? substituteExpr(stmt.condition, map) : null,
        update: stmt.update !== null ? substituteExpr(stmt.update, map) : null,
        body: substituteBlock(stmt.body, map),
    };
}
function substituteForInit(init, map) {
    if (init.kind === "varDecl")
        return { ...init, value: substituteVarDecl(init.value, map) };
    if (init.kind === "declGroup")
        return { ...init, value: init.value.map((d) => substituteVarDecl(d, map)) };
    if (init.kind === "expr")
        return { ...init, value: substituteExpr(init.value, map) };
    return init;
}
function substituteWhile(stmt, map) {
    return {
        ...stmt,
        condition: substituteExpr(stmt.condition, map),
        body: substituteBlock(stmt.body, map),
    };
}
function substituteReturn(stmt, map) {
    return { ...stmt, value: stmt.value !== null ? substituteExpr(stmt.value, map) : null };
}
function inferTypeArgs(typeParams, params, argTypes) {
    const map = new Map();
    for (let i = 0; i < params.length; i += 1) {
        const param = params[i];
        const argType = argTypes[i];
        if (param === undefined || argType === null || argType === undefined)
            continue;
        if (!inferFromPair(param.type, argType, typeParams, map)) {
            return null;
        }
    }
    for (const tp of typeParams) {
        if (!map.has(tp))
            return null;
    }
    return map;
}
function inferFromPair(paramType, argType, typeParams, map) {
    if (paramType.kind === "NamedType" && typeParams.includes(paramType.name)) {
        const concrete = stripRef(argType);
        const existing = map.get(paramType.name);
        if (existing === undefined) {
            map.set(paramType.name, concrete);
            return true;
        }
        return sameType(existing, concrete);
    }
    if (isReferenceType(paramType)) {
        return inferFromPair(paramType.referredType, argType, typeParams, map);
    }
    if (isPointerType(paramType)) {
        return (isPointerType(argType) &&
            inferFromPair(paramType.pointeeType, argType.pointeeType, typeParams, map));
    }
    if (isTemplateInstanceType(paramType)) {
        if (!isTemplateInstanceType(argType) ||
            paramType.template.name !== argType.template.name ||
            paramType.templateArgs.length !== argType.templateArgs.length) {
            return false;
        }
        for (let i = 0; i < paramType.templateArgs.length; i += 1) {
            const pt = paramType.templateArgs[i];
            const at = argType.templateArgs[i];
            if (pt !== undefined && at !== undefined) {
                if (!inferFromPair(pt, at, typeParams, map)) {
                    return false;
                }
            }
        }
        return true;
    }
    return true;
}
function stripRef(type) {
    return isReferenceType(type) ? type.referredType : type;
}
function instantiationKey(name, map, typeParams) {
    const args = typeParams.map((p) => {
        const t = map.get(p);
        return t !== undefined ? typeNodeKey(t) : "?";
    });
    return `${name}<${args.join(",")}>`;
}
function typeNodeKey(type) {
    switch (type.kind) {
        case "PrimitiveType":
            return type.name;
        case "NamedType":
            return type.name;
        case "ArrayType":
            return `arr(${typeNodeKey(type.elementType)})`;
        case "PointerType":
            return `ptr(${typeNodeKey(type.pointeeType)})`;
        case "ReferenceType":
            return `ref(${typeNodeKey(type.referredType)})`;
        case "TemplateInstanceType":
            return `${type.template.name}<${type.templateArgs.map(typeNodeKey).join(",")}>`;
    }
}

function compareValues(left, right, operator, line, fail) {
    if (isNumericRuntimeValue(left) && isNumericRuntimeValue(right)) {
        const operands = toNumericOperands(left, right, line, fail);
        return comparePrimitive(operands.left, operands.right, operator);
    }
    if (left.kind === "pointer" && right.kind === "int" && right.value === 0n) {
        const equal = left.target === null;
        if (operator !== "==" && operator !== "!=")
            fail("type mismatch in comparison", line);
        return operator === "==" ? equal : !equal;
    }
    if (left.kind === "int" && left.value === 0n && right.kind === "pointer") {
        const equal = right.target === null;
        if (operator !== "==" && operator !== "!=")
            fail("type mismatch in comparison", line);
        return operator === "==" ? equal : !equal;
    }
    if (left.kind !== right.kind) {
        fail("type mismatch in comparison", line);
    }
    switch (left.kind) {
        case "int":
            return comparePrimitive(left.value, right.value, operator);
        case "double":
            return comparePrimitive(left.value, right.value, operator);
        case "bool":
            return comparePrimitive(left.value, right.value, operator);
        case "char":
            return comparePrimitive(left.value, right.value, operator);
        case "string":
            return comparePrimitive(left.value, right.value, operator);
        case "pointer":
            return comparePrimitive(left.target, right.target, operator);
        case "array":
            return fail("array comparison is not supported", line);
        case "object":
            return fail(`${left.objectKind} comparison is not supported`, line);
        case "reference":
            return fail("reference comparison is not supported", line);
    }
}
function compareSortableValues(left, right, descending, line, fail) {
    const result = compareSortable(left, right, line, fail);
    return descending ? -result : result;
}
function compareSortable(left, right, line, fail) {
    if (left.kind === "object" && left.objectKind === "pair") {
        if (right.kind !== "object" || right.objectKind !== "pair") {
            fail("type mismatch in pair sort", line);
        }
        const firstCmp = compareSortable(left.first, right.first, line, fail);
        if (firstCmp !== 0)
            return firstCmp;
        return compareSortable(left.second, right.second, line, fail);
    }
    if (left.kind === "object" && left.objectKind === "tuple") {
        if (right.kind !== "object" || right.objectKind !== "tuple") {
            fail("type mismatch in tuple sort", line);
        }
        for (let i = 0; i < left.values.length; i++) {
            const lv = left.values[i];
            const rv = right.values[i];
            if (lv === undefined || rv === undefined)
                break;
            const cmp = compareSortable(lv, rv, line, fail);
            if (cmp !== 0)
                return cmp;
        }
        return 0;
    }
    const leftValue = sortablePrimitive(left, line, fail);
    const rightValue = sortablePrimitive(right, line, fail);
    if (leftValue < rightValue)
        return -1;
    if (leftValue > rightValue)
        return 1;
    return 0;
}
function isNumericRuntimeValue(value) {
    return value.kind === "int" || value.kind === "double" || value.kind === "char";
}
function toNumericOperands(left, right, line, fail) {
    if (!isNumericRuntimeValue(left) || !isNumericRuntimeValue(right)) {
        fail("type mismatch: expected numeric", line);
    }
    if (left.kind === "double" || right.kind === "double") {
        return {
            mode: "double",
            left: left.kind === "double" ? left.value : Number(toIntegerValue(left)),
            right: right.kind === "double" ? right.value : Number(toIntegerValue(right)),
        };
    }
    return { mode: "int", left: toIntegerValue(left), right: toIntegerValue(right) };
}
function toIntegerValue(value) {
    if (value.kind === "int") {
        return value.value;
    }
    return BigInt(value.kind === "char" ? (value.value.codePointAt(0) ?? 0) : value.value);
}
function comparePrimitive(left, right, operator) {
    if (left === null || right === null || typeof left === "object" || typeof right === "object") {
        const equal = sameLocation(left, right);
        switch (operator) {
            case "==":
                return equal;
            case "!=":
                return !equal;
            default:
                return false;
        }
    }
    switch (operator) {
        case "==":
            return left === right;
        case "!=":
            return left !== right;
        case "<":
            return left < right;
        case "<=":
            return left <= right;
        case ">":
            return left > right;
        case ">=":
            return left >= right;
    }
}
function sortablePrimitive(value, line, fail) {
    if (value.kind === "int" ||
        value.kind === "double" ||
        value.kind === "bool" ||
        value.kind === "string") {
        return value.value;
    }
    fail("sort supports only primitive, pair, and tuple vector values", line);
}

const freeCallHandlers$1 = new Map();
const templateCallHandlers$1 = new Map();
const methodRegistrations$1 = [];
const memberRegistrations$1 = [];
function registerFreeCall$1(name, handler) {
    freeCallHandlers$1.set(name, handler);
}
function registerTemplateCall$1(name, handler) {
    templateCallHandlers$1.set(name, handler);
}
function registerMethodHandler$1(registration) {
    methodRegistrations$1.push(registration);
}
function registerMemberHandler$1(registration) {
    memberRegistrations$1.push(registration);
}
function dispatchFreeCall$1(callee, args, line, ctx) {
    const handler = freeCallHandlers$1.get(callee);
    return handler !== undefined ? handler(args, line, ctx) : null;
}
function dispatchTemplateCall$1(expr, ctx) {
    const handler = templateCallHandlers$1.get(expr.callee.template);
    return handler !== undefined ? handler(expr, ctx) : null;
}
function dispatchMethodCall$1(receiver, method, args, line, ctx) {
    for (const reg of methodRegistrations$1) {
        if (reg.matches(receiver))
            return reg.handle(receiver, method, args, line, ctx);
    }
    return null;
}
function dispatchMemberAccess$1(receiver, member, line, ctx) {
    for (const reg of memberRegistrations$1) {
        if (reg.matches(receiver))
            return reg.handle(receiver, member, line, ctx);
    }
    return null;
}

function evalMakePair(args, line, ctx) {
    const spec = getBuiltinTemplateFactorySpec("make_pair");
    if (spec === null)
        ctx.fail("make_pair: internal error", line);
    if (args.length !== spec.maxArgs) {
        ctx.fail(`make_pair requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const firstExpr = args[0];
    const secondExpr = args[1];
    if (firstExpr === undefined || secondExpr === undefined) {
        ctx.fail(`make_pair requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const first = ctx.ensureNotVoid(ctx.ensureInitialized(ctx.evaluateExpr(firstExpr), line, "value"), line);
    const second = ctx.ensureNotVoid(ctx.ensureInitialized(ctx.evaluateExpr(secondExpr), line, "value"), line);
    return {
        kind: "object",
        objectKind: "pair",
        type: {
            ...pairType(ctx.runtimeValueToType(first, line), ctx.runtimeValueToType(second, line)),
        },
        first,
        second,
    };
}
function evalMakeTuple(args, line, ctx) {
    const spec = getBuiltinTemplateFactorySpec("make_tuple");
    if (spec === null)
        ctx.fail("make_tuple: internal error", line);
    if (args.length < spec.minArgs) {
        ctx.fail(`make_tuple requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const values = args.map((arg) => ctx.ensureNotVoid(ctx.ensureInitialized(ctx.evaluateExpr(arg), line, "value"), line));
    return {
        kind: "object",
        objectKind: "tuple",
        type: { ...tupleType(values.map((v) => ctx.runtimeValueToType(v, line))) },
        values,
    };
}
registerFreeCall$1("make_pair", evalMakePair);
registerFreeCall$1("make_tuple", evalMakeTuple);

function evalTupleGet(expr, ctx) {
    const index = getSingleIntTemplateArg(expr.callee);
    if (index === null)
        ctx.fail("get requires a single non-negative integer template argument", expr.line);
    const tupleExpr = expr.args[0];
    if (tupleExpr === undefined || expr.args.length !== 1) {
        ctx.fail("get requires exactly 1 argument", expr.line);
    }
    return getTupleElementValue(tupleExpr, index, expr.line, ctx);
}
registerTemplateCall$1("get", evalTupleGet);
function getTupleElementValue(tupleExpr, index, line, ctx) {
    const tupleValue = ctx.ensureInitialized(ctx.evaluateExpr(tupleExpr), line, "tuple");
    if (tupleValue.kind !== "object" || tupleValue.objectKind !== "tuple") {
        ctx.fail("type mismatch: expected tuple", line);
    }
    const elementTypes = tupleElementTypes(tupleValue.type);
    if (index >= elementTypes.length || index < 0) {
        ctx.fail(`tuple index ${index.toString()} out of range for tuple of size ${tupleValue.values.length}`, line);
    }
    const elementValue = tupleValue.values[index];
    if (elementValue === undefined) {
        ctx.fail(`tuple index ${index.toString()} out of range for tuple of size ${tupleValue.values.length}`, line);
    }
    return ctx.ensureNotVoid(ctx.ensureInitialized(elementValue, line, "tuple element"), line);
}

const MAP_METHOD_SPECS = {
    size: { name: "size", minArgs: 0, maxArgs: 0, returns: "int" },
    empty: { name: "empty", minArgs: 0, maxArgs: 0, returns: "bool" },
};
function getMapMethodSpec(name) {
    return MAP_METHOD_SPECS[name] ?? null;
}

const PAIR_MEMBER_SPECS = {
    first: { name: "first" },
    second: { name: "second" },
};
function getPairMemberSpec(name) {
    return PAIR_MEMBER_SPECS[name] ?? null;
}

function evalPairMember(receiver, member, line, ctx) {
    const spec = getPairMemberSpec(member);
    if (spec === null)
        ctx.fail(`unknown pair member '${member}'`, line);
    return spec.name === "first" ? receiver.first : receiver.second;
}
function evalMapMethod(receiver, method, args, line, ctx) {
    const mapSpec = getMapMethodSpec(method);
    if (mapSpec === null)
        ctx.fail(`unknown map method '${method}'`, line);
    if (args.length < mapSpec.minArgs || args.length > mapSpec.maxArgs) {
        ctx.fail(`${method} requires no arguments`, line);
    }
    if (mapSpec.name === "empty") {
        return { kind: "bool", value: receiver.entries.length === 0 };
    }
    return { kind: "int", value: BigInt(receiver.entries.length) };
}
registerMemberHandler$1({
    matches: (v) => v.kind === "object" && v.objectKind === "pair",
    handle: (receiver, member, line, ctx) => evalPairMember(receiver, member, line, ctx),
});
registerMethodHandler$1({
    matches: (v) => v.kind === "object" && v.objectKind === "map",
    handle: (receiver, method, args, line, ctx) => evalMapMethod(receiver, method, args, line, ctx),
});

function cloneRuntimeValue(value, ctx) {
    if (value.kind === "object") {
        if (value.objectKind === "vector") {
            const orig = ctx.arrays.get(value.ref);
            if (orig === undefined)
                return value;
            return ctx.allocVector(value.type, orig.values.map((v) => cloneRuntimeValue(v, ctx)));
        }
        if (value.objectKind === "pair") {
            return {
                ...value,
                first: cloneRuntimeValue(value.first, ctx),
                second: cloneRuntimeValue(value.second, ctx),
            };
        }
        if (value.objectKind === "tuple") {
            return { ...value, values: value.values.map((v) => cloneRuntimeValue(v, ctx)) };
        }
    }
    return value;
}

function evalSort(args, line, ctx) {
    const store = expectVectorRange(args, "sort", line, ctx);
    const descending = isDescendingSortComparator(args[2], line, ctx);
    store.values.sort((left, right) => compareSortableValues(left, right, descending, line, ctx.fail.bind(ctx)));
}
function evalReverse(args, line, ctx) {
    const store = expectVectorRange(args, "reverse", line, ctx);
    store.values.reverse();
}
function evalFill(args, line, ctx) {
    const store = expectVectorRange(args, "fill", line, ctx);
    const fillArg = args[2];
    if (fillArg === undefined)
        ctx.fail("fill requires exactly 3 arguments", line);
    const fillValue = ctx.castToElementType(ctx.evaluateExpr(fillArg), vectorElementType(store.type), line);
    store.values = store.values.map(() => cloneRuntimeValue(fillValue, ctx));
}
function expectVectorRange(args, callee, line, ctx) {
    const beginExpr = args[0];
    const endExpr = args[1];
    if (beginExpr === undefined || endExpr === undefined) {
        ctx.fail(`${callee} requires exactly 2 iterator arguments`, line);
    }
    const beginValue = ctx.ensureInitialized(ctx.evaluateExpr(beginExpr), line, "iterator");
    const endValue = ctx.ensureInitialized(ctx.evaluateExpr(endExpr), line, "iterator");
    if (beginValue.kind !== "object" ||
        beginValue.objectKind !== "iterator" ||
        endValue.kind !== "object" ||
        endValue.objectKind !== "iterator") {
        ctx.fail(`${callee} requires vector iterators`, line);
    }
    if (beginValue.ref !== endValue.ref) {
        ctx.fail(`${callee} requires iterators from the same vector`, line);
    }
    const store = ctx.arrays.get(beginValue.ref);
    if (store === undefined)
        ctx.fail("invalid array reference", line);
    if (!isVectorType(store.type))
        ctx.fail(`${callee} requires a vector range`, line);
    if (beginValue.index !== 0 || endValue.index !== store.values.length) {
        ctx.fail(`${callee} currently requires the full vector range`, line);
    }
    return store;
}
function isDescendingSortComparator(expr, line, ctx) {
    if (expr === undefined)
        return false;
    if (isValidBuiltinTemplateComparatorCall(expr)) {
        return true;
    }
    ctx.fail("unsupported sort comparator", line);
}
registerFreeCall$1("sort", (args, line, ctx) => {
    evalSort(args, line, ctx);
    return { kind: "void" };
});
registerFreeCall$1("reverse", (args, line, ctx) => {
    evalReverse(args, line, ctx);
    return { kind: "void" };
});
registerFreeCall$1("fill", (args, line, ctx) => {
    evalFill(args, line, ctx);
    return { kind: "void" };
});

function evalAbs(args, line, ctx) {
    const spec = getBuiltinValueFunctionSpec("abs");
    if (spec === null)
        ctx.fail("abs: internal error", line);
    if (args.length !== spec.maxArgs) {
        ctx.fail(`abs requires ${describeBuiltinArity(spec)} argument`, line);
    }
    const value = ctx.expectInt(ctx.evaluateExpr(args[0]), line).value;
    return { kind: "int", value: value < 0n ? -value : value };
}
function evalMax(args, line, ctx) {
    const spec = getBuiltinValueFunctionSpec("max");
    if (spec === null)
        ctx.fail("max: internal error", line);
    if (args.length !== spec.maxArgs) {
        ctx.fail(`max requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const left = ctx.expectInt(ctx.evaluateExpr(args[0]), line).value;
    const right = ctx.expectInt(ctx.evaluateExpr(args[1]), line).value;
    return { kind: "int", value: left > right ? left : right };
}
function evalMin(args, line, ctx) {
    const spec = getBuiltinValueFunctionSpec("min");
    if (spec === null)
        ctx.fail("min: internal error", line);
    if (args.length !== spec.maxArgs) {
        ctx.fail(`min requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const left = ctx.expectInt(ctx.evaluateExpr(args[0]), line).value;
    const right = ctx.expectInt(ctx.evaluateExpr(args[1]), line).value;
    return { kind: "int", value: left < right ? left : right };
}
function evalSwap(args, line, ctx) {
    const spec = getBuiltinValueFunctionSpec("swap");
    if (spec === null)
        ctx.fail("swap: internal error", line);
    if (args.length !== spec.maxArgs) {
        ctx.fail(`swap requires ${describeBuiltinArity(spec)} arguments`, line);
    }
    const left = args[0];
    const right = args[1];
    if (left === undefined ||
        right === undefined ||
        !ctx.isAssignableTarget(left) ||
        !ctx.isAssignableTarget(right)) {
        ctx.fail("swap arguments must be lvalues", line);
    }
    const leftValue = ctx.readAssignTarget(left, line);
    const rightValue = ctx.readAssignTarget(right, line);
    ctx.writeAssignTarget(left, rightValue, line);
    ctx.writeAssignTarget(right, leftValue, line);
    return { kind: "void" };
}
registerFreeCall$1("abs", evalAbs);
registerFreeCall$1("max", evalMax);
registerFreeCall$1("min", evalMin);
registerFreeCall$1("swap", evalSwap);

const VECTOR_METHOD_SPECS = {
    begin: { name: "begin", minArgs: 0, maxArgs: 0, returns: "iterator" },
    end: { name: "end", minArgs: 0, maxArgs: 0, returns: "iterator" },
    push_back: { name: "push_back", minArgs: 1, maxArgs: 1, returns: "void" },
    pop_back: { name: "pop_back", minArgs: 0, maxArgs: 0, returns: "void" },
    size: { name: "size", minArgs: 0, maxArgs: 0, returns: "int" },
    back: { name: "back", minArgs: 0, maxArgs: 0, returns: "element" },
    empty: { name: "empty", minArgs: 0, maxArgs: 0, returns: "bool" },
    clear: { name: "clear", minArgs: 0, maxArgs: 0, returns: "void" },
    resize: { name: "resize", minArgs: 1, maxArgs: 2, returns: "void" },
};
function getVectorMethodSpec(name) {
    return VECTOR_METHOD_SPECS[name] ?? null;
}
function describeVectorMethodArgs(spec) {
    if (spec.maxArgs === 0)
        return "no arguments";
    if (spec.minArgs === spec.maxArgs && spec.minArgs === 1)
        return "exactly 1 argument";
    if (spec.minArgs === spec.maxArgs)
        return `exactly ${spec.minArgs.toString()} arguments`;
    if (spec.minArgs + 1 === spec.maxArgs) {
        return `${spec.minArgs.toString()} or ${spec.maxArgs.toString()} arguments`;
    }
    return `${spec.minArgs.toString()} to ${spec.maxArgs.toString()} arguments`;
}

function evalVectorConstructor(type, args, line, ctx) {
    let values = [];
    if (args.length === 1) {
        const size = ctx.expectInt(args[0], line).value;
        if (size < 0n)
            ctx.fail("vector size must be non-negative", line);
        values = Array.from({ length: Number(size) }, () => ctx.defaultValueForType(vectorElementType(type), line));
    }
    else if (args.length === 2) {
        const size = ctx.expectInt(args[0], line).value;
        if (size < 0n)
            ctx.fail("vector size must be non-negative", line);
        const proto = ctx.castToElementType(args[1], vectorElementType(type), line);
        values = Array.from({ length: Number(size) }, () => cloneRuntimeValue(proto, ctx));
    }
    else if (args.length > 2) {
        ctx.fail("too many arguments for vector constructor", line);
    }
    return ctx.allocVector(type, values);
}
function evalVectorMethod(receiver, method, args, vStore, line, ctx) {
    const vecSpec = getVectorMethodSpec(method);
    if (vecSpec === null)
        ctx.fail(`unknown vector method '${method}'`, line);
    if (args.length < vecSpec.minArgs || args.length > vecSpec.maxArgs) {
        ctx.fail(`${method} requires ${describeVectorMethodArgs(vecSpec)}`, line);
    }
    return applyMethod(receiver, vecSpec.name, args, vStore, line, ctx);
}
registerTemplateCall$1("vector", (expr, ctx) => {
    const elementType = getSingleTypeTemplateArg(expr.callee);
    if (elementType === null) {
        return ctx.fail("vector constructor requires exactly 1 type argument", expr.line);
    }
    const args = expr.args.map((arg) => ctx.evaluateExpr(arg));
    return evalVectorConstructor(vectorType(elementType), args, expr.line, ctx);
});
registerMethodHandler$1({
    matches: (v) => v.kind === "object" && v.objectKind === "vector",
    handle: (receiver, method, args, line, ctx) => {
        const vectorValue = ctx.expectVector(receiver, line);
        const store = ctx.arrays.get(vectorValue.ref);
        if (store === undefined) {
            return ctx.fail("invalid array reference", line);
        }
        return evalVectorMethod(vectorValue, method, args, store, line, ctx);
    },
});
function applyMethod(receiver, method, args, vStore, line, ctx) {
    switch (method) {
        case "begin":
            return {
                kind: "object",
                objectKind: "iterator",
                type: iteratorType(vStore.type),
                ref: receiver.ref,
                index: 0,
            };
        case "end":
            return {
                kind: "object",
                objectKind: "iterator",
                type: iteratorType(vStore.type),
                ref: receiver.ref,
                index: vStore.values.length,
            };
        case "push_back": {
            const value = ctx.castToElementType(ctx.evaluateExpr(args[0]), vectorElementType(vStore.type), line);
            vStore.values.push(value);
            return { kind: "void" };
        }
        case "pop_back":
            if (vStore.values.length === 0)
                ctx.fail("pop_back on empty vector", line);
            vStore.values.pop();
            return { kind: "void" };
        case "size":
            return { kind: "int", value: BigInt(vStore.values.length) };
        case "back": {
            const last = vStore.values[vStore.values.length - 1];
            if (last === undefined)
                ctx.fail("back on empty vector", line);
            return last;
        }
        case "empty":
            return { kind: "bool", value: vStore.values.length === 0 };
        case "clear":
            vStore.values = [];
            return { kind: "void" };
        case "resize": {
            const newSize = ctx.expectInt(ctx.evaluateExpr(args[0]), line).value;
            if (newSize < 0n)
                ctx.fail("resize size must be non-negative", line);
            const targetSize = Number(newSize);
            if (targetSize < vStore.values.length) {
                vStore.values = vStore.values.slice(0, targetSize);
            }
            else {
                const fillArg = args[1];
                const fillProto = fillArg !== undefined
                    ? ctx.castToElementType(ctx.evaluateExpr(fillArg), vectorElementType(vStore.type), line)
                    : null;
                while (vStore.values.length < targetSize) {
                    vStore.values.push(fillProto !== null
                        ? cloneRuntimeValue(fillProto, ctx)
                        : ctx.defaultValueForType(vectorElementType(vStore.type), line));
                }
            }
            return { kind: "void" };
        }
    }
}

function tryEvaluateBuiltinCall(callee, args, line, ctx) {
    return dispatchFreeCall$1(callee, args, line, ctx);
}
function evaluateTemplateCall(expr, ctx) {
    if (getBuiltinTemplateComparatorSpec(expr.callee.template) !== null) {
        return ctx.fail(`'${expr.callee.template}' was not declared in this scope`, expr.line);
    }
    return (dispatchTemplateCall$1(expr, ctx) ??
        ctx.fail(`unsupported template call '${expr.callee.template}'`, expr.line));
}
function evaluateMethodCall(receiverExpr, method, args, line, ctx) {
    const receiver = ctx.evaluateExpr(receiverExpr);
    return (dispatchMethodCall$1(receiver, method, args, line, ctx) ??
        ctx.fail("type mismatch: expected array/vector/pair/map", line));
}
function evaluateMemberAccess(receiverExpr, member, line, ctx) {
    const receiver = ctx.evaluateExpr(receiverExpr);
    return (dispatchMemberAccess$1(receiver, member, line, ctx) ??
        ctx.fail("type mismatch: expected pair", line));
}

class PauseTrap {
    constructor(stepCount, reason, debugInfo) {
        this.stepCount = stepCount;
        this.reason = reason;
        this.debugInfo = debugInfo;
    }
}
class InterpreterRuntimeCore {
    constructor(program, input, options) {
        this.inputIndex = 0;
        this.globals = new Map();
        this.functions = new Map();
        this.templateFunctions = new Map();
        this.output = { stdout: "", stderr: "" };
        this.arrays = new Map();
        this.nextArrayRef = 1;
        this.currentFunction = "<global>";
        this.currentLine = 1;
        this.scopeStack = [];
        this.frameStack = [];
        this.currentExecutionRange = null;
        this.stepCount = 0;
        this.coutFixed = false;
        this.coutPrecision = null;
        this.program = program;
        this.options = options;
        this.inputTokens = input
            .split(/\s+/)
            .map((v) => v.trim())
            .filter((v) => v.length > 0);
    }
    defineArrayDecl(decl, scope) {
        for (const dimension of decl.dimensions) {
            if (dimension < 0n) {
                this.fail("array size must be non-negative", decl.line);
            }
        }
        const arrayValue = this.createFixedArrayValue(decl.type, decl.dimensions, decl.line);
        this.applyArrayInitializers(arrayValue, decl.initializers, decl.line);
        this.defineInScope(scope, decl.name, arrayValue, decl.line);
    }
    expectInt(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind === "char") {
            return { kind: "int", value: BigInt(initialized.value.codePointAt(0) ?? 0) };
        }
        if (initialized.kind !== "int") {
            this.fail("type mismatch: expected int", line);
        }
        return initialized;
    }
    expectDouble(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind !== "double") {
            this.fail("type mismatch: expected double", line);
        }
        return initialized;
    }
    expectBool(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind !== "bool") {
            this.fail("type mismatch: expected bool", line);
        }
        return initialized;
    }
    evaluateCondition(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind === "bool") {
            return initialized.value;
        }
        if (initialized.kind === "int") {
            return initialized.value !== 0n;
        }
        if (initialized.kind === "double") {
            return initialized.value !== 0;
        }
        if (initialized.kind === "char") {
            return initialized.value !== "\0";
        }
        this.fail("cannot convert value to bool", line);
    }
    expectArray(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind !== "array") {
            this.fail("type mismatch: expected array/vector", line);
        }
        return initialized;
    }
    expectVector(value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind !== "object" || initialized.objectKind !== "vector") {
            this.fail("type mismatch: expected vector", line);
        }
        return initialized;
    }
    ensureInitialized(value, line, name) {
        if (value.kind === "uninitialized") {
            this.fail(`use of uninitialized variable '${name}'`, line);
        }
        return value;
    }
    ensureNotVoid(value, line) {
        if (value.kind === "void") {
            this.fail("void value is not allowed in expression", line);
        }
        return value;
    }
    assignFromInput(target, token, line) {
        const current = this.readAssignTarget(target, line);
        if (current.kind === "int") {
            this.writeAssignTarget(target, { kind: "int", value: BigInt(token) }, line);
            return;
        }
        if (current.kind === "bool") {
            if (token !== "0" && token !== "1") {
                this.fail(`cannot convert '${token}' to bool`, line);
            }
            this.writeAssignTarget(target, { kind: "bool", value: token === "1" }, line);
            return;
        }
        if (current.kind === "double") {
            this.writeAssignTarget(target, { kind: "double", value: Number(token) }, line);
            return;
        }
        if (current.kind === "string") {
            this.writeAssignTarget(target, { kind: "string", value: token }, line);
            return;
        }
        if (current.kind === "char") {
            if (Array.from(token).length !== 1) {
                this.fail(`cannot convert '${token}' to char`, line);
            }
            this.writeAssignTarget(target, { kind: "char", value: token }, line);
            return;
        }
        if (current.kind === "uninitialized") {
            const expectedType = current.expectedType;
            if (expectedType.kind === "PrimitiveType" &&
                (expectedType.name === "int" || expectedType.name === "long long")) {
                this.writeAssignTarget(target, { kind: "int", value: BigInt(token) }, line);
            }
            else if (expectedType.kind === "PrimitiveType" && expectedType.name === "double") {
                this.writeAssignTarget(target, { kind: "double", value: Number(token) }, line);
            }
            else if (expectedType.kind === "PrimitiveType" && expectedType.name === "bool") {
                if (token !== "0" && token !== "1") {
                    this.fail(`cannot convert '${token}' to bool`, line);
                }
                this.writeAssignTarget(target, { kind: "bool", value: token === "1" }, line);
            }
            else if (expectedType.kind === "PrimitiveType" && expectedType.name === "char") {
                if (Array.from(token).length !== 1) {
                    this.fail(`cannot convert '${token}' to char`, line);
                }
                this.writeAssignTarget(target, { kind: "char", value: token }, line);
            }
            else {
                this.writeAssignTarget(target, { kind: "string", value: token }, line);
            }
            return;
        }
        this.fail("invalid cin target", line);
    }
    readAssignTarget(target, line) {
        return this.readLocation(this.resolveAssignTargetLocation(target, line), line);
    }
    writeAssignTarget(target, value, line) {
        this.writeLocation(this.resolveAssignTargetLocation(target, line), value, line);
    }
    currentScope() {
        const scope = this.scopeStack[this.scopeStack.length - 1];
        if (scope === undefined) {
            this.fail("internal scope error", this.currentLine);
        }
        return scope;
    }
    step(location, kind, level = kind === "statement" ? 1 : 2) {
        this.stepCount += 1;
        this.currentLine = location.line;
        this.currentExecutionRange = {
            startLine: location.line,
            startCol: location.col,
            endLine: location.endLine,
            endCol: location.endCol,
            level,
        };
        const top = this.frameStack[this.frameStack.length - 1];
        if (top !== undefined) {
            top.line = location.line;
        }
        const capture = this.options.statementDebug !== true || kind === "statement";
        const debugInfo = capture ? this.buildDebugInfo() : null;
        const action = this.options.onStep?.({
            line: location.line,
            kind,
            executionRange: this.currentExecutionRange,
            stepCount: this.stepCount,
            callStack: this.frameStack.map((frame) => ({
                functionName: frame.functionName,
                line: frame.line,
            })),
            debugInfo,
        });
        if (action === "pause") {
            throw new PauseTrap(this.stepCount, "step", debugInfo ?? this.buildDebugInfo());
        }
    }
    fail(message, line) {
        const stackFrames = this.frameStack.length > 0
            ? [...this.frameStack]
                .map((frame, index, frames) => ({
                functionName: frame.functionName,
                line: index === frames.length - 1 ? line : frame.line,
            }))
                .reverse()
            : [{ functionName: this.currentFunction, line }];
        throw new RuntimeTrap(message, stackFrames);
    }
    expectPrimitiveType(type, line) {
        if (!isPrimitiveType(type)) {
            this.fail(`expected primitive type, got '${this.typeKindName(type)}'`, line);
        }
        return type;
    }
    isVoidType(type) {
        return isPrimitiveType(type) && type.name === "void";
    }
    normalizePrimitiveType(type, line) {
        const primitive = this.expectPrimitiveType(type, line);
        return primitive.name;
    }
    intToChar(value, line) {
        const numeric = Number(value);
        if (!Number.isSafeInteger(numeric) || numeric < 0 || numeric > 0x10ffff) {
            this.fail("cannot convert 'int' to 'char'", line);
        }
        const text = String.fromCodePoint(numeric);
        if (Array.from(text).length !== 1) {
            this.fail("cannot convert 'int' to 'char'", line);
        }
        return { kind: "char", value: text };
    }
    allocateArray(type, values) {
        const ref = this.nextArrayRef;
        this.nextArrayRef += 1;
        this.arrays.set(ref, { type, values });
        return { kind: "array", ref, type };
    }
    allocateVector(type, values) {
        const ref = this.nextArrayRef;
        this.nextArrayRef += 1;
        this.arrays.set(ref, { type, values });
        return { kind: "object", objectKind: "vector", ref, type };
    }
}

class InterpreterRuntimeTypeSupport extends InterpreterRuntimeCore {
    castToElementType(value, type, line) {
        return this.assertType(type, value, line);
    }
    defaultValueForType(type, line) {
        if (isPrimitiveType(type)) {
            if (type.name === "int" || type.name === "long long") {
                return { kind: "int", value: 0n };
            }
            if (type.name === "double") {
                return { kind: "double", value: 0 };
            }
            if (type.name === "bool") {
                return { kind: "bool", value: false };
            }
            if (type.name === "char") {
                return { kind: "char", value: "\0" };
            }
            if (type.name === "string") {
                return { kind: "string", value: "" };
            }
            this.fail("element type cannot be void", line);
        }
        if (isVectorType(type)) {
            return this.allocateVector(type, []);
        }
        if (isMapType(type)) {
            return {
                kind: "object",
                objectKind: "map",
                type,
                entries: [],
            };
        }
        if (isPairType(type)) {
            return {
                kind: "object",
                objectKind: "pair",
                type,
                first: this.defaultValueForType(pairFirstType(type), line),
                second: this.defaultValueForType(pairSecondType(type), line),
            };
        }
        if (isTupleType(type)) {
            return {
                kind: "object",
                objectKind: "tuple",
                type,
                values: tupleElementTypes(type).map((elementType) => this.defaultValueForType(elementType, line)),
            };
        }
        if (isTemplateInstanceType(type)) {
            this.fail(`default value is not defined for '${typeToString(type)}'`, line);
        }
        this.fail("fixed array value requires dimensions", line);
    }
    assertPrimitiveType(type, value, line) {
        const normalizedType = this.normalizePrimitiveType(type, line);
        if (normalizedType === "void") {
            return { kind: "void" };
        }
        const runtimeType = normalizedType === "long long" ? "int" : normalizedType;
        if (value.kind === "uninitialized") {
            const expectedType = value.expectedType;
            if (!isPrimitiveType(expectedType)) {
                return this.assertType(type, value, line);
            }
            const expectedRuntimeType = expectedType.name === "long long" ? "int" : expectedType.name;
            if (expectedRuntimeType !== runtimeType) {
                return this.coerceRuntimeValue(runtimeType, value, line);
            }
            return value;
        }
        return this.coerceRuntimeValue(runtimeType, value, line);
    }
    assertType(type, value, line) {
        if (isReferenceType(type)) {
            this.fail("reference values require a bound location", line);
        }
        if (isPrimitiveType(type)) {
            return this.assertPrimitiveType(type, value, line);
        }
        if (isPointerType(type)) {
            if (value.kind === "pointer") {
                if (value.target === null) {
                    return { kind: "pointer", pointeeType: type.pointeeType, target: null };
                }
                if (!this.sameType(type.pointeeType, value.pointeeType)) {
                    this.fail(`cannot convert '${this.typeToRuntimeString({ kind: "PointerType", pointeeType: value.pointeeType })}' to '${this.typeToRuntimeString(type)}'`, line);
                }
                return value;
            }
            if (value.kind === "int" && value.value === 0n) {
                return { kind: "pointer", pointeeType: type.pointeeType, target: null };
            }
            if (value.kind === "uninitialized") {
                return { kind: "uninitialized", expectedType: type };
            }
            this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
        }
        if (isPairType(type)) {
            if (value.kind === "uninitialized") {
                return { kind: "uninitialized", expectedType: type };
            }
            if (value.kind !== "object" || value.objectKind !== "pair") {
                this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
            }
            return {
                kind: "object",
                objectKind: "pair",
                type,
                first: this.assertType(pairFirstType(type), value.first, line),
                second: this.assertType(pairSecondType(type), value.second, line),
            };
        }
        if (isMapType(type)) {
            if (value.kind === "uninitialized") {
                return { kind: "uninitialized", expectedType: type };
            }
            if (value.kind !== "object" || value.objectKind !== "map") {
                this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
            }
            return {
                kind: "object",
                objectKind: "map",
                type,
                entries: value.entries.map((entry) => ({
                    key: this.assertType(mapKeyType(type), entry.key, line),
                    value: this.assertType(mapValueType(type), entry.value, line),
                })),
            };
        }
        if (isTupleType(type)) {
            if (value.kind === "uninitialized") {
                return { kind: "uninitialized", expectedType: type };
            }
            if (value.kind !== "object" || value.objectKind !== "tuple") {
                this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
            }
            const elementTypes = tupleElementTypes(type);
            if (value.values.length !== elementTypes.length) {
                this.fail(`cannot convert '${this.typeToRuntimeString(value.type)}' to '${this.typeToRuntimeString(type)}'`, line);
            }
            return {
                kind: "object",
                objectKind: "tuple",
                type,
                values: elementTypes.map((elementType, index) => this.assertType(elementType, value.values[index], line)),
            };
        }
        if (isIteratorType(type)) {
            if (value.kind === "uninitialized") {
                return { kind: "uninitialized", expectedType: type };
            }
            if (value.kind !== "object" ||
                value.objectKind !== "iterator" ||
                !this.sameType(type, value.type)) {
                const actualType = value.kind === "object" && value.objectKind === "iterator"
                    ? this.typeToRuntimeString(value.type)
                    : value.kind;
                this.fail(`cannot convert '${actualType}' to '${this.typeToRuntimeString(type)}'`, line);
            }
            return value;
        }
        if (isVectorType(type)) {
            if (value.kind !== "object" || value.objectKind !== "vector") {
                this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
            }
            if (!this.sameType(type, value.type)) {
                this.fail(`cannot convert '${this.typeToRuntimeString(value.type)}' to '${this.typeToRuntimeString(type)}'`, line);
            }
            return value;
        }
        if (value.kind !== "array") {
            this.fail(`cannot convert '${value.kind}' to '${this.typeKindName(type)}'`, line);
        }
        if (isArrayType(type) && !isArrayType(value.type)) {
            this.fail("cannot convert 'vector' to 'array'", line);
        }
        if ((isArrayType(type) || isVectorType(type)) &&
            (isArrayType(value.type) || isVectorType(value.type)) &&
            !this.sameType(isArrayType(type) ? type.elementType : vectorElementType(type), isArrayType(value.type) ? value.type.elementType : vectorElementType(value.type))) {
            this.fail(`cannot convert '${this.typeToRuntimeString(value.type)}' to '${this.typeToRuntimeString(type)}'`, line);
        }
        return value;
    }
    typeKindName(type) {
        if (isPrimitiveType(type)) {
            return type.name;
        }
        if (isArrayType(type))
            return "array";
        if (isVectorType(type))
            return "vector";
        if (isMapType(type))
            return "map";
        if (isPairType(type))
            return "pair";
        if (isTupleType(type))
            return "tuple";
        if (isTemplateInstanceType(type))
            return type.template.name;
        if (isPointerType(type))
            return "pointer";
        return "reference";
    }
    serializeScope(scope) {
        return Array.from(scope.entries())
            .map(([name, value]) => this.serializeNamedValue(name, value))
            .sort((left, right) => left.name.localeCompare(right.name));
    }
    serializeNamedValue(name, value) {
        if (value.kind === "reference") {
            return {
                name,
                kind: "reference",
                value: this.serializeValue(this.readLocation(value.target, this.currentLine)),
            };
        }
        return {
            name,
            kind: value.kind === "object" ? value.objectKind : value.kind,
            value: this.serializeValue(value),
        };
    }
    serializeValue(value) {
        switch (value.kind) {
            case "array":
                return `<array#${value.ref}>`;
            case "object":
                switch (value.objectKind) {
                    case "vector":
                        return `<vector#${value.ref}>`;
                    case "iterator":
                        return `<iterator:${typeToString(value.type)}@${value.ref}:${value.index}>`;
                    case "pair":
                        return `(${this.serializeValue(value.first)}, ${this.serializeValue(value.second)})`;
                    case "map":
                        return `{${value.entries
                            .map((entry) => `${this.serializeValue(entry.key)}: ${this.serializeValue(entry.value)}`)
                            .join(", ")}}`;
                    case "tuple":
                        return `(${value.values.map((element) => this.serializeValue(element)).join(", ")})`;
                }
            case "pointer":
                return value.target === null ? "nullptr" : `<pointer:${typeToString(value.pointeeType)}>`;
            case "reference":
                return this.serializeValue(this.readLocation(value.target, this.currentLine));
            case "uninitialized":
                return `<uninitialized:${typeToString(value.expectedType)}>`;
            case "bool":
                return value.value ? "true" : "false";
            default:
                return stringifyValue(value);
        }
    }
    coerceRuntimeValue(expected, value, line) {
        const initialized = this.ensureInitialized(value, line, "value");
        if (initialized.kind === expected) {
            return initialized;
        }
        if (initialized.kind === "reference") {
            return this.coerceRuntimeValue(expected, this.readLocation(initialized.target, line), line);
        }
        if (expected === "double" && initialized.kind === "int") {
            return { kind: "double", value: Number(initialized.value) };
        }
        if (expected === "double" && initialized.kind === "char") {
            return { kind: "double", value: Number(initialized.value.codePointAt(0) ?? 0) };
        }
        if (expected === "int" && initialized.kind === "double") {
            if (!Number.isFinite(initialized.value) || !Number.isInteger(initialized.value)) {
                this.fail("cannot convert 'double' to 'int'", line);
            }
            return { kind: "int", value: BigInt(initialized.value) };
        }
        if (expected === "int" && initialized.kind === "char") {
            return { kind: "int", value: BigInt(initialized.value.codePointAt(0) ?? 0) };
        }
        if (expected === "char" && initialized.kind === "int") {
            return this.intToChar(initialized.value, line);
        }
        if (expected === "char" && initialized.kind === "double") {
            if (!Number.isFinite(initialized.value) || !Number.isInteger(initialized.value)) {
                this.fail("cannot convert 'double' to 'char'", line);
            }
            return this.intToChar(BigInt(initialized.value), line);
        }
        if (expected === "char" && initialized.kind === "string") {
            if (Array.from(initialized.value).length !== 1) {
                this.fail("cannot convert 'string' to 'char'", line);
            }
            return { kind: "char", value: initialized.value };
        }
        if (expected === "string" && initialized.kind === "char") {
            return { kind: "string", value: initialized.value };
        }
        this.fail(`cannot convert '${initialized.kind}' to '${expected}'`, line);
    }
    sameType(left, right) {
        if (isPrimitiveType(left) || isPrimitiveType(right)) {
            return (isPrimitiveType(left) &&
                isPrimitiveType(right) &&
                normalizeIntName(left.name) === normalizeIntName(right.name));
        }
        if (isArrayType(left) || isArrayType(right)) {
            return (isArrayType(left) &&
                isArrayType(right) &&
                this.sameType(left.elementType, right.elementType));
        }
        if (isTemplateInstanceType(left) || isTemplateInstanceType(right)) {
            return (isTemplateInstanceType(left) &&
                isTemplateInstanceType(right) &&
                left.template.name === right.template.name &&
                left.templateArgs.length === right.templateArgs.length &&
                left.templateArgs.every((templateArg, index) => {
                    const rightTemplateArg = right.templateArgs[index];
                    return rightTemplateArg !== undefined && this.sameType(templateArg, rightTemplateArg);
                }));
        }
        if (isPointerType(left) || isPointerType(right)) {
            return (isPointerType(left) &&
                isPointerType(right) &&
                this.sameType(left.pointeeType, right.pointeeType));
        }
        return (isReferenceType(left) &&
            isReferenceType(right) &&
            this.sameType(left.referredType, right.referredType));
    }
    typeToRuntimeString(type) {
        return typeToString(type);
    }
}

class InterpreterRuntimeSupport extends InterpreterRuntimeTypeSupport {
    defineInScope(scope, name, value, line) {
        if (scope.has(name)) {
            this.fail(`redefinition of '${name}'`, line);
        }
        scope.set(name, value);
    }
    define(name, value) {
        this.defineInScope(this.currentScope(), name, value, this.currentLine);
    }
    resolve(name, line) {
        const raw = this.resolveRaw(name, line);
        if (raw.kind === "reference") {
            return this.readLocation(raw.target, line);
        }
        return raw;
    }
    resolveRaw(name, line) {
        for (let i = this.scopeStack.length - 1; i >= 0; i -= 1) {
            const scope = this.scopeStack[i];
            if (scope === undefined) {
                continue;
            }
            const found = scope.get(name);
            if (found !== undefined) {
                return found;
            }
        }
        const globalValue = this.globals.get(name);
        if (globalValue !== undefined) {
            return globalValue;
        }
        this.fail(`'${name}' was not declared in this scope`, line);
    }
    resolveBindingLocation(name, line) {
        for (let i = this.scopeStack.length - 1; i >= 0; i -= 1) {
            const scope = this.scopeStack[i];
            if (scope === undefined || !scope.has(name)) {
                continue;
            }
            const value = scope.get(name);
            if (value === undefined) {
                break;
            }
            if (value.kind === "reference") {
                return value.target;
            }
            return { kind: "binding", scope, name, type: this.runtimeValueToType(value, line) };
        }
        if (this.globals.has(name)) {
            const value = this.globals.get(name);
            if (value === undefined) {
                this.fail(`'${name}' was not declared in this scope`, line);
            }
            if (value.kind === "reference") {
                return value.target;
            }
            return {
                kind: "binding",
                scope: this.globals,
                name,
                type: this.runtimeValueToType(value, line),
            };
        }
        this.fail(`'${name}' was not declared in this scope`, line);
    }
    assign(name, value, line) {
        const raw = this.resolveRaw(name, line);
        if (raw.kind === "reference") {
            this.writeLocation(raw.target, value, line);
            return;
        }
        for (let i = this.scopeStack.length - 1; i >= 0; i -= 1) {
            const scope = this.scopeStack[i];
            if (scope === undefined) {
                continue;
            }
            if (scope.has(name)) {
                const current = scope.get(name);
                if (current !== undefined) {
                    scope.set(name, this.assignWithCurrentType(current, value, line));
                    return;
                }
            }
        }
        if (this.globals.has(name)) {
            const current = this.globals.get(name);
            if (current !== undefined) {
                this.globals.set(name, this.assignWithCurrentType(current, value, line));
                return;
            }
        }
        this.fail(`'${name}' was not declared in this scope`, line);
    }
    assignWithCurrentType(current, value, line) {
        if (current.kind === "uninitialized") {
            return this.assertType(current.expectedType, value, line);
        }
        if (current.kind === "array") {
            this.fail("cannot assign to array value directly", line);
        }
        if (current.kind === "pointer") {
            return this.assertType({ kind: "PointerType", pointeeType: current.pointeeType }, value, line);
        }
        if (current.kind === "reference") {
            this.writeLocation(current.target, value, line);
            return current;
        }
        if (current.kind === "object") {
            return this.assertType(current.type, value, line);
        }
        if (current.kind === "void") {
            this.fail("cannot assign to void", line);
        }
        return this.coerceRuntimeValue(current.kind, value, line);
    }
    createFixedArrayValue(type, dimensions, line) {
        const size = dimensions[0];
        if (size === undefined) {
            this.fail("missing array dimension", line);
        }
        const values = Array.from({ length: Number(size) }, () => {
            if (type.elementType.kind === "ArrayType") {
                return this.createFixedArrayValue(type.elementType, dimensions.slice(1), line);
            }
            return this.defaultValueForType(type.elementType, line);
        });
        return this.allocateArray(type, values);
    }
    applyArrayInitializers(target, initializers, line) {
        const flatTargets = this.flattenArrayElements(target, line);
        if (initializers.length > flatTargets.length) {
            this.fail("too many initializers for array", line);
        }
        for (let i = 0; i < initializers.length; i += 1) {
            const init = initializers[i];
            const targetSlot = flatTargets[i];
            if (init === undefined || targetSlot === undefined) {
                continue;
            }
            targetSlot.assign(this.evaluateExpr(init), init.line);
        }
    }
    flattenArrayElements(target, line) {
        const arrayValue = this.expectArray(target, line);
        const store = this.arrays.get(arrayValue.ref);
        if (store === undefined) {
            this.fail("invalid array reference", line);
        }
        const slots = [];
        for (let i = 0; i < store.values.length; i += 1) {
            const elementType = isArrayType(store.type)
                ? store.type.elementType
                : vectorElementType(store.type);
            if (elementType.kind === "ArrayType") {
                const nested = store.values[i];
                if (nested !== undefined) {
                    slots.push(...this.flattenArrayElements(nested, line));
                }
                continue;
            }
            slots.push({
                assign: (value, assignLine) => {
                    store.values[i] = this.castToElementType(value, elementType, assignLine);
                },
            });
        }
        return slots;
    }
    readLocation(location, line) {
        switch (location.kind) {
            case "binding": {
                const value = location.scope.get(location.name);
                if (value === undefined) {
                    this.fail(`'${location.name}' was not declared in this scope`, line);
                }
                if (value.kind === "reference") {
                    return this.readLocation(value.target, line);
                }
                return value;
            }
            case "array": {
                const store = this.arrays.get(location.ref);
                if (store === undefined) {
                    this.fail("invalid array reference", line);
                }
                if (location.index < 0 || location.index >= store.values.length) {
                    this.fail(`index ${location.index.toString()} out of range for array of size ${store.values.length}`, line);
                }
                const value = store.values[location.index];
                if (value === undefined) {
                    this.fail("invalid index access", line);
                }
                return value.kind === "reference" ? this.readLocation(value.target, line) : value;
            }
            case "object": {
                const parent = this.readLocation(location.parent, line);
                if (location.objectKind === "map") {
                    if (parent.kind !== "object" || parent.objectKind !== "map") {
                        this.fail("type mismatch: expected map", line);
                    }
                    const entry = parent.entries[location.entryIndex];
                    if (entry === undefined) {
                        this.fail("invalid map entry access", line);
                    }
                    if (location.access === "entry") {
                        return {
                            kind: "object",
                            objectKind: "pair",
                            type: isMapType(parent.type)
                                ? pairType(mapKeyType(parent.type), mapValueType(parent.type))
                                : location.type,
                            first: entry.key,
                            second: entry.value.kind === "reference"
                                ? this.readLocation(entry.value.target, line)
                                : entry.value,
                        };
                    }
                    return entry.value.kind === "reference"
                        ? this.readLocation(entry.value.target, line)
                        : entry.value;
                }
                if (location.objectKind === "pair") {
                    if (parent.kind !== "object" || parent.objectKind !== "pair") {
                        this.fail("type mismatch: expected pair", line);
                    }
                    const memberValue = location.member === "first" ? parent.first : parent.second;
                    return memberValue.kind === "reference"
                        ? this.readLocation(memberValue.target, line)
                        : memberValue;
                }
                if (parent.kind !== "object" || parent.objectKind !== "tuple") {
                    this.fail("type mismatch: expected tuple", line);
                }
                const tupleValue = parent.values[location.index];
                if (tupleValue === undefined) {
                    this.fail(`tuple index ${location.index.toString()} out of range for tuple of size ${parent.values.length}`, line);
                }
                return tupleValue.kind === "reference"
                    ? this.readLocation(tupleValue.target, line)
                    : tupleValue;
            }
            case "string": {
                const parent = this.readLocation(location.parent, line);
                if (parent.kind !== "string") {
                    this.fail("type mismatch: expected string", line);
                }
                if (location.index < 0 || location.index >= parent.value.length) {
                    this.fail(`index ${location.index.toString()} out of range for string of size ${parent.value.length}`, line);
                }
                return { kind: "char", value: parent.value[location.index] ?? "\0" };
            }
        }
    }
    writeLocation(location, value, line) {
        switch (location.kind) {
            case "binding": {
                const current = location.scope.get(location.name);
                if (current === undefined) {
                    this.fail(`'${location.name}' was not declared in this scope`, line);
                }
                if (current.kind === "reference") {
                    this.writeLocation(current.target, value, line);
                    return;
                }
                location.scope.set(location.name, this.assignWithCurrentType(current, value, line));
                return;
            }
            case "array": {
                const store = this.arrays.get(location.ref);
                if (store === undefined) {
                    this.fail("invalid array reference", line);
                }
                if (location.index < 0 || location.index >= store.values.length) {
                    this.fail(`index ${location.index.toString()} out of range for array of size ${store.values.length}`, line);
                }
                store.values[location.index] = this.castToElementType(value, location.type, line);
                return;
            }
            case "object": {
                const current = this.readLocation(location.parent, line);
                if (location.objectKind === "map") {
                    if (current.kind !== "object" || current.objectKind !== "map") {
                        this.fail("type mismatch: expected map", line);
                    }
                    const entry = current.entries[location.entryIndex];
                    if (entry === undefined) {
                        this.fail("invalid map entry access", line);
                    }
                    const nextEntries = current.entries.map((candidate, index) => {
                        if (index !== location.entryIndex) {
                            return candidate;
                        }
                        if (location.access === "entry") {
                            const assigned = this.assertType(location.type, value, line);
                            if (assigned.kind !== "object" || assigned.objectKind !== "pair") {
                                this.fail("map entry assignment requires pair", line);
                            }
                            return {
                                key: this.assertType(mapKeyType(current.type), assigned.first, line),
                                value: this.assertType(mapValueType(current.type), assigned.second, line),
                            };
                        }
                        return {
                            key: candidate.key,
                            value: this.assertType(location.type, value, line),
                        };
                    });
                    this.writeLocation(location.parent, {
                        kind: "object",
                        objectKind: "map",
                        type: current.type,
                        entries: nextEntries,
                    }, line);
                    return;
                }
                if (location.objectKind === "pair") {
                    if (current.kind !== "object" || current.objectKind !== "pair") {
                        this.fail("type mismatch: expected pair", line);
                    }
                    const assigned = this.assertType(location.type, value, line);
                    this.writeLocation(location.parent, {
                        kind: "object",
                        objectKind: "pair",
                        type: current.type,
                        first: location.member === "first" ? assigned : current.first,
                        second: location.member === "second" ? assigned : current.second,
                    }, line);
                    return;
                }
                if (current.kind !== "object" || current.objectKind !== "tuple") {
                    this.fail("type mismatch: expected tuple", line);
                }
                if (location.index < 0 || location.index >= current.values.length) {
                    this.fail(`tuple index ${location.index.toString()} out of range for tuple of size ${current.values.length}`, line);
                }
                const nextValues = [...current.values];
                nextValues[location.index] = this.assertType(location.type, value, line);
                this.writeLocation(location.parent, {
                    kind: "object",
                    objectKind: "tuple",
                    type: current.type,
                    values: nextValues,
                }, line);
                return;
            }
            case "string": {
                const current = this.readLocation(location.parent, line);
                if (current.kind !== "string") {
                    this.fail("type mismatch: expected string", line);
                }
                const assigned = this.assertType({ kind: "PrimitiveType", name: "char" }, value, line);
                if (assigned.kind !== "char") {
                    this.fail("string element assignment requires char", line);
                }
                const next = current.value.slice(0, location.index) +
                    assigned.value +
                    current.value.slice(location.index + 1);
                this.writeLocation(location.parent, { kind: "string", value: next }, line);
                return;
            }
        }
    }
    runtimeValueToType(value, _line) {
        switch (value.kind) {
            case "int":
                return { kind: "PrimitiveType", name: "int" };
            case "double":
                return { kind: "PrimitiveType", name: "double" };
            case "bool":
                return { kind: "PrimitiveType", name: "bool" };
            case "char":
                return { kind: "PrimitiveType", name: "char" };
            case "string":
                return { kind: "PrimitiveType", name: "string" };
            case "object":
                return value.type;
            case "array":
                return value.type;
            case "pointer":
                return { kind: "PointerType", pointeeType: value.pointeeType };
            case "reference":
                return value.type;
            case "uninitialized":
                return value.expectedType;
            case "void":
                return { kind: "PrimitiveType", name: "void" };
        }
    }
}

class InterpreterRuntime extends InterpreterRuntimeSupport {
}
function toRuntimeError(error) {
    return toRuntimeErrorInfo(error);
}
function buildDebugInfoView(currentLine, executionRange, frameStack, scopeStack, globals, arrays, inputTokens, inputIndex, serializeScope, serializeValue) {
    return {
        currentLine,
        executionRange,
        callStack: frameStack.map((frame) => ({
            functionName: frame.functionName,
            line: frame.line,
        })),
        localVars: scopeStack.map((scope, index) => ({
            name: `scope#${index}`,
            vars: serializeScope(scope),
        })),
        globalVars: serializeScope(globals),
        arrays: Array.from(arrays.entries()).map(([ref, store]) => ({
            ref,
            elementType: typeToString(isVectorType(store.type) ? vectorElementType(store.type) : store.type.elementType),
            dynamic: isVectorType(store.type),
            values: store.values.map((value) => serializeValue(value)),
        })),
        watchList: [],
        input: {
            tokens: [...inputTokens],
            nextIndex: inputIndex,
        },
    };
}

class InterpreterEvaluator extends InterpreterRuntime {
    get evalCtx() {
        return {
            evaluateExpr: (expr) => this.evaluateExpr(expr),
            fail: (msg, line) => this.fail(msg, line),
            expectInt: (v, line) => this.expectInt(v, line),
            expectBool: (v, line) => this.expectBool(v, line),
            expectArray: (v, line) => this.expectArray(v, line),
            expectVector: (v, line) => this.expectVector(v, line),
            ensureInitialized: (v, line, what) => this.ensureInitialized(v, line, what),
            ensureNotVoid: (v, line) => this.ensureNotVoid(v, line),
            castToElementType: (v, t, line) => this.castToElementType(v, t, line),
            runtimeValueToType: (v, line) => this.runtimeValueToType(v, line),
            defaultValueForType: (t, line) => this.defaultValueForType(t, line),
            isAssignableTarget: (expr) => this.isAssignableTarget(expr),
            readAssignTarget: (target, line) => this.readLocation(this.resolveAssignTargetLocation(target, line), line),
            writeAssignTarget: (target, value, line) => this.writeLocation(this.resolveAssignTargetLocation(target, line), value, line),
            resolveAssignTargetLocation: (target, line) => this.resolveAssignTargetLocation(target, line),
            readLocation: (loc, line) => this.readLocation(loc, line),
            writeLocation: (loc, value, line) => this.writeLocation(loc, value, line),
            allocVector: (type, values) => this.allocateVector(type, values),
            arrays: this.arrays,
            findOrInsertMapEntry: (mapValue, key, line) => this.findOrInsertMapEntry(mapValue, key, line),
        };
    }
    evaluateExpr(expr) {
        this.step(expr, "expression");
        switch (expr.kind) {
            case "Literal":
                if (expr.valueType === "int")
                    return { kind: "int", value: expr.value };
                if (expr.valueType === "double")
                    return { kind: "double", value: expr.value };
                if (expr.valueType === "bool")
                    return { kind: "bool", value: expr.value };
                if (expr.valueType === "char")
                    return { kind: "char", value: expr.value };
                return { kind: "string", value: expr.value };
            case "Identifier":
                if (expr.name === "endl")
                    return { kind: "string", value: "\n" };
                if (expr.name === "nullptr")
                    return {
                        kind: "pointer",
                        pointeeType: { kind: "PrimitiveType", name: "void" },
                        target: null,
                    };
                return this.resolve(expr.name, expr.line);
            case "TemplateIdExpr":
                return this.fail(`'${expr.template}' was not declared in this scope`, expr.line);
            case "AddressOfExpr": {
                const location = this.resolveAssignTargetLocation(expr.target, expr.line);
                return {
                    kind: "pointer",
                    pointeeType: location.kind === "string" ? { kind: "PrimitiveType", name: "char" } : location.type,
                    target: location,
                };
            }
            case "DerefExpr": {
                const location = this.resolvePointerLocation(expr.pointer, expr.line);
                return this.readLocation(location, expr.line);
            }
            case "CallExpr": {
                const fn = this.functions.get(expr.callee);
                if (fn !== undefined) {
                    const argValues = expr.args.map((arg, index) => {
                        const param = fn.params[index];
                        if (param !== undefined && param.type.kind === "ReferenceType") {
                            if (!this.isAssignableTarget(arg)) {
                                this.fail("reference argument must be an lvalue", arg.line);
                            }
                            return {
                                kind: "reference",
                                target: this.resolveAssignTargetLocation(arg, arg.line),
                                type: param.type.referredType,
                            };
                        }
                        return { kind: "value", value: this.evaluateExpr(arg) };
                    });
                    return this.invokeFunction(fn, argValues);
                }
                const templateFn = this.templateFunctions.get(expr.callee);
                if (templateFn !== undefined) {
                    return this.invokeTemplateFunction(templateFn, expr.args, expr.line);
                }
                const builtinResult = tryEvaluateBuiltinCall(expr.callee, expr.args, expr.line, this.evalCtx);
                if (builtinResult !== null) {
                    return builtinResult;
                }
                return this.fail(`'${expr.callee}' was not declared in this scope`, expr.line);
            }
            case "TemplateCallExpr":
                if (this.templateFunctions.has(expr.callee.template)) {
                    return this.invokeExplicitTemplateFunction(expr);
                }
                return evaluateTemplateCall(expr, this.evalCtx);
            case "MemberAccessExpr":
                return evaluateMemberAccess(expr.receiver, expr.member, expr.line, this.evalCtx);
            case "MethodCallExpr":
                return evaluateMethodCall(expr.receiver, expr.method, expr.args, expr.line, this.evalCtx);
            case "IndexExpr":
                return this.getIndexedValue(expr.target, expr.index, expr.line);
            case "ConditionalExpr": {
                const condition = this.evaluateExpr(expr.condition);
                const selected = this.evaluateCondition(condition, expr.condition.line)
                    ? this.evaluateExpr(expr.thenExpr)
                    : this.evaluateExpr(expr.elseExpr);
                if (expr.resolvedType === null) {
                    return selected;
                }
                return this.assertType(expr.resolvedType, selected, expr.line);
            }
            case "UnaryExpr": {
                if (expr.operator === "!") {
                    const value = this.expectBool(this.evaluateExpr(expr.operand), expr.line);
                    return { kind: "bool", value: !value.value };
                }
                if (expr.operator === "-") {
                    const value = this.ensureNotVoid(this.ensureInitialized(this.evaluateExpr(expr.operand), expr.line, "operand"), expr.line);
                    if (value.kind === "double") {
                        return { kind: "double", value: -value.value };
                    }
                    const intValue = this.expectInt(value, expr.line);
                    return { kind: "int", value: -intValue.value };
                }
                if (expr.operator === "~") {
                    const value = this.expectInt(this.evaluateExpr(expr.operand), expr.line);
                    return { kind: "int", value: ~value.value };
                }
                if (!this.isAssignableTarget(expr.operand)) {
                    this.fail("increment/decrement target must be a variable", expr.line);
                }
                const targetLocation = this.resolveAssignTargetLocation(expr.operand, expr.line);
                const currentValue = this.readLocation(targetLocation, expr.line);
                if (currentValue.kind === "pointer") {
                    const pointerDelta = expr.operator === "++" ? 1n : -1n;
                    const nextPointer = this.offsetPointer(currentValue, pointerDelta, expr.line);
                    this.writeLocation(targetLocation, nextPointer, expr.line);
                    return expr.isPostfix ? currentValue : nextPointer;
                }
                const delta = expr.operator === "++" ? 1n : -1n;
                const numericCurrent = this.expectInt(currentValue, expr.line);
                const numericUpdated = currentValue.kind === "char"
                    ? this.intToChar(numericCurrent.value + delta, expr.line)
                    : { kind: "int", value: numericCurrent.value + delta };
                this.writeLocation(targetLocation, numericUpdated, expr.line);
                return expr.isPostfix ? numericCurrent : numericUpdated;
            }
            case "CastExpr": {
                const raw = this.ensureInitialized(this.evaluateExpr(expr.operand), expr.line, "operand");
                const target = expr.castType.name;
                if (target === "bool") {
                    if (raw.kind === "int")
                        return { kind: "bool", value: raw.value !== 0n };
                    if (raw.kind === "double")
                        return { kind: "bool", value: raw.value !== 0 };
                    if (raw.kind === "char")
                        return { kind: "bool", value: raw.value !== "\0" };
                    if (raw.kind === "bool")
                        return raw;
                    return this.fail(`cannot cast '${raw.kind}' to 'bool'`, expr.line);
                }
                if (target === "int" || target === "long long") {
                    if (raw.kind === "bool")
                        return { kind: "int", value: raw.value ? 1n : 0n };
                    if (raw.kind === "double") {
                        if (!Number.isFinite(raw.value)) {
                            return this.fail("cannot cast non-finite 'double' to 'int'", expr.line);
                        }
                        return { kind: "int", value: BigInt(Math.trunc(raw.value)) };
                    }
                    return this.coerceRuntimeValue("int", raw, expr.line);
                }
                if (target === "double") {
                    if (raw.kind === "bool")
                        return { kind: "double", value: raw.value ? 1.0 : 0.0 };
                    return this.coerceRuntimeValue("double", raw, expr.line);
                }
                if (target === "char") {
                    if (raw.kind === "double") {
                        if (!Number.isFinite(raw.value)) {
                            return this.fail("cannot cast non-finite 'double' to 'char'", expr.line);
                        }
                        return this.intToChar(BigInt(Math.trunc(raw.value)), expr.line);
                    }
                    return this.coerceRuntimeValue("char", raw, expr.line);
                }
                return this.fail(`unsupported cast target '${target}'`, expr.line);
            }
            case "BinaryExpr":
                return this.evaluateBinary(expr);
            case "AssignExpr": {
                const rightValue = this.ensureInitialized(this.evaluateExpr(expr.value), expr.line, "rhs");
                if (expr.target.kind === "Identifier") {
                    const current = this.resolve(expr.target.name, expr.line);
                    const assigned = this.resolveAssignedValue(expr.operator, current, rightValue, expr.line);
                    this.assign(expr.target.name, assigned, expr.line);
                    return assigned;
                }
                let assigned = rightValue;
                if (expr.operator !== "=") {
                    const currentVal = this.readLocation(this.resolveAssignTargetLocation(expr.target, expr.line), expr.line);
                    assigned = this.resolveAssignedValue(expr.operator, currentVal, rightValue, expr.line);
                }
                this.writeLocation(this.resolveAssignTargetLocation(expr.target, expr.line), assigned, expr.line);
                return assigned;
            }
            case "InitListExpr":
                return this.fail("initializer list is not valid in expression context", expr.line);
        }
    }
    invokeTemplateFunction(templateFn, argExprs, line) {
        if (argExprs.length !== templateFn.params.length) {
            this.fail(`'${templateFn.name}' requires ${templateFn.params.length.toString()} arguments`, line);
        }
        const argValues = argExprs.map((argExpr, index) => {
            const param = templateFn.params[index];
            if (param !== undefined && param.type.kind === "ReferenceType") {
                if (!this.isAssignableTarget(argExpr)) {
                    this.fail("reference argument must be an lvalue", argExpr.line);
                }
                return {
                    kind: "reference",
                    target: this.resolveAssignTargetLocation(argExpr, argExpr.line),
                    type: param.type.referredType,
                };
            }
            return { kind: "value", value: this.evaluateExpr(argExpr) };
        });
        const argTypes = argValues.map((a) => a.kind === "value"
            ? this.runtimeValueToType(a.value, line)
            : this.runtimeValueToType(this.readLocation(a.target, line), line));
        const map = inferTypeArgs(templateFn.typeParams, templateFn.params, argTypes);
        if (map === null) {
            this.fail(`cannot deduce template arguments for '${templateFn.name}'`, line);
        }
        const instantiated = instantiateFunction(templateFn, map);
        return this.invokeFunction(instantiated, argValues);
    }
    resolveAssignTargetLocation(target, line) {
        switch (target.kind) {
            case "Identifier":
                return this.resolveBindingLocation(target.name, line);
            case "IndexExpr":
                return this.resolveIndexedLocation(target.target, target.index, line);
            case "DerefExpr":
                return this.resolvePointerLocation(target.pointer, line);
            case "MemberAccessExpr":
                return this.resolveMemberAccessLocation(target.receiver, target.member, line);
            case "TemplateCallExpr":
                return this.resolveTemplateCallLocation(target, line);
        }
    }
    isAssignableTarget(expr) {
        return (expr.kind === "Identifier" ||
            expr.kind === "IndexExpr" ||
            expr.kind === "DerefExpr" ||
            expr.kind === "MemberAccessExpr" ||
            isTupleGetTemplateCall(expr));
    }
    resolveTemplateCallLocation(expr, line) {
        if (expr.callee.template === "get") {
            const arg = expr.callee.templateArgs[0];
            if (arg === undefined || arg.kind !== "IntTemplateArg") {
                this.fail("get requires exactly 1 integer template argument and 1 value argument", line);
            }
            const tupleExpr = expr.args[0];
            if (tupleExpr === undefined || expr.args.length !== 1) {
                this.fail("get requires exactly 1 integer template argument and 1 value argument", line);
            }
            return this.resolveTupleElementLocation(tupleExpr, arg.value, line);
        }
        this.fail("template call is not assignable", line);
    }
    invokeExplicitTemplateFunction(expr) {
        const templateFn = this.templateFunctions.get(expr.callee.template);
        if (templateFn === undefined) {
            return this.fail(`'${expr.callee.template}' was not declared in this scope`, expr.line);
        }
        if (expr.callee.templateArgs.length !== templateFn.typeParams.length) {
            this.fail(`'${templateFn.name}' requires ${templateFn.typeParams.length.toString()} template argument${templateFn.typeParams.length === 1 ? "" : "s"}`, expr.line);
        }
        const map = new Map();
        for (let i = 0; i < templateFn.typeParams.length; i += 1) {
            const typeParam = templateFn.typeParams[i];
            const templateArg = expr.callee.templateArgs[i];
            if (typeParam === undefined || templateArg?.kind !== "TypeTemplateArg") {
                this.fail(`explicit template arguments for '${templateFn.name}' must be types`, expr.line);
            }
            map.set(typeParam, templateArg.type);
        }
        const instantiated = instantiateFunction(templateFn, map);
        const argValues = expr.args.map((arg, index) => {
            const param = instantiated.params[index];
            if (param !== undefined && param.type.kind === "ReferenceType") {
                if (!this.isAssignableTarget(arg)) {
                    this.fail("reference argument must be an lvalue", arg.line);
                }
                return {
                    kind: "reference",
                    target: this.resolveAssignTargetLocation(arg, arg.line),
                    type: param.type.referredType,
                };
            }
            return { kind: "value", value: this.evaluateExpr(arg) };
        });
        return this.invokeFunction(instantiated, argValues);
    }
    resolvePointerLocation(pointerExpr, line) {
        const pointer = this.ensureInitialized(this.evaluateExpr(pointerExpr), line, "pointer");
        if (pointer.kind !== "pointer") {
            this.fail("type mismatch: expected pointer", line);
        }
        if (pointer.target === null) {
            this.fail("dereference of null pointer", line);
        }
        return pointer.target;
    }
    resolveMemberAccessLocation(receiverExpr, member, line) {
        if (!this.isAssignableTarget(receiverExpr)) {
            this.fail("member access target must be assignable", line);
        }
        const parent = this.resolveAssignTargetLocation(receiverExpr, line);
        const receiver = this.readLocation(parent, line);
        if (receiver.kind !== "object" || receiver.objectKind !== "pair") {
            this.fail("type mismatch: expected pair", line);
        }
        if (member === "first") {
            return {
                kind: "object",
                objectKind: "pair",
                parent,
                member,
                type: receiver.type.templateArgs[0],
            };
        }
        if (member === "second") {
            return {
                kind: "object",
                objectKind: "pair",
                parent,
                member,
                type: receiver.type.templateArgs[1],
            };
        }
        this.fail(`unknown pair member '${member}'`, line);
    }
    resolveIndexedLocation(targetExpr, indexExpr, line) {
        const targetValue = this.ensureInitialized(this.evaluateExpr(targetExpr), line, "value");
        if (targetValue.kind === "string") {
            const index = this.expectInt(this.evaluateExpr(indexExpr), line).value;
            if (targetExpr.kind !== "Identifier" &&
                targetExpr.kind !== "IndexExpr" &&
                targetExpr.kind !== "DerefExpr") {
                this.fail("string index target must be assignable", line);
            }
            return {
                kind: "string",
                parent: this.resolveAssignTargetLocation(targetExpr, line),
                index: Number(index),
            };
        }
        if (targetValue.kind === "object" && targetValue.objectKind === "map") {
            if (targetExpr.kind !== "Identifier" &&
                targetExpr.kind !== "IndexExpr" &&
                targetExpr.kind !== "DerefExpr") {
                this.fail("map index target must be assignable", line);
            }
            const parent = this.resolveAssignTargetLocation(targetExpr, line);
            const keyValue = this.ensureNotVoid(this.ensureInitialized(this.assertType(targetValue.type.templateArgs[0] ?? { kind: "PrimitiveType", name: "int" }, this.evaluateExpr(indexExpr), line), line, "map key"), line);
            const entryIndex = this.findOrInsertMapEntry(targetValue, keyValue, line);
            return {
                kind: "object",
                objectKind: "map",
                parent,
                entryIndex,
                type: mapValueType(targetValue.type),
                access: "value",
            };
        }
        const index = this.expectInt(this.evaluateExpr(indexExpr), line).value;
        const target = targetValue.kind === "object" && targetValue.objectKind === "vector"
            ? targetValue
            : this.expectArray(targetValue, line);
        const store = this.arrays.get(target.ref);
        if (store === undefined) {
            this.fail("invalid array reference", line);
        }
        if (index < 0n || index >= BigInt(store.values.length)) {
            this.fail(`index ${index.toString()} out of range for array of size ${store.values.length}`, line);
        }
        return {
            kind: "array",
            ref: target.ref,
            index: Number(index),
            type: target.kind === "object"
                ? vectorElementType(target.type)
                : isVectorType(store.type)
                    ? vectorElementType(store.type)
                    : store.type.elementType,
        };
    }
    resolveTupleElementLocation(tupleExpr, index, line) {
        if (!this.isAssignableTarget(tupleExpr)) {
            this.fail("tuple get target must be assignable", line);
        }
        const parent = this.resolveAssignTargetLocation(tupleExpr, line);
        const tupleValue = this.readLocation(parent, line);
        if (tupleValue.kind !== "object" || tupleValue.objectKind !== "tuple") {
            this.fail("type mismatch: expected tuple", line);
        }
        const elementType = tupleElementTypes(tupleValue.type)[index];
        if (elementType === undefined) {
            this.fail(`tuple index ${index.toString()} out of range for tuple of size ${tupleValue.values.length}`, line);
        }
        return { kind: "object", objectKind: "tuple", parent, index, type: elementType };
    }
    getIndexedValue(targetExpr, indexExpr, line) {
        return this.readLocation(this.resolveIndexedLocation(targetExpr, indexExpr, line), line);
    }
    setIndexedValue(targetExpr, indexExpr, value, line) {
        this.writeLocation(this.resolveIndexedLocation(targetExpr, indexExpr, line), value, line);
    }
    evaluateBinary(expr) {
        if (expr.operator === "&&") {
            const left = this.expectBool(this.evaluateExpr(expr.left), expr.line);
            if (!left.value)
                return { kind: "bool", value: false };
            const right = this.expectBool(this.evaluateExpr(expr.right), expr.line);
            return { kind: "bool", value: right.value };
        }
        if (expr.operator === "||") {
            const left = this.expectBool(this.evaluateExpr(expr.left), expr.line);
            if (left.value)
                return { kind: "bool", value: true };
            const right = this.expectBool(this.evaluateExpr(expr.right), expr.line);
            return { kind: "bool", value: right.value };
        }
        const left = this.ensureNotVoid(this.ensureInitialized(this.evaluateExpr(expr.left), expr.line, "left operand"), expr.line);
        const right = this.ensureNotVoid(this.ensureInitialized(this.evaluateExpr(expr.right), expr.line, "right operand"), expr.line);
        if (expr.operator === "+" && left.kind === "string" && right.kind === "string") {
            return { kind: "string", value: left.value + right.value };
        }
        if (expr.operator === "==" ||
            expr.operator === "!=" ||
            expr.operator === "<" ||
            expr.operator === "<=" ||
            expr.operator === ">" ||
            expr.operator === ">=") {
            return {
                kind: "bool",
                value: compareValues(left, right, expr.operator, expr.line, this.fail.bind(this)),
            };
        }
        if (expr.operator === "<<" ||
            expr.operator === ">>" ||
            expr.operator === "&" ||
            expr.operator === "^" ||
            expr.operator === "|") {
            const leftInt = this.expectInt(left, expr.line);
            const rightInt = this.expectInt(right, expr.line);
            switch (expr.operator) {
                case "<<":
                    return {
                        kind: "int",
                        value: leftInt.value << this.normalizeShiftAmount(rightInt.value, expr.line),
                    };
                case ">>":
                    return {
                        kind: "int",
                        value: leftInt.value >> this.normalizeShiftAmount(rightInt.value, expr.line),
                    };
                case "&":
                    return { kind: "int", value: leftInt.value & rightInt.value };
                case "^":
                    return { kind: "int", value: leftInt.value ^ rightInt.value };
                case "|":
                    return { kind: "int", value: leftInt.value | rightInt.value };
            }
        }
        const pointerResult = this.tryEvaluatePointerArithmetic(expr.operator, left, right, expr.line);
        if (pointerResult !== null) {
            return pointerResult;
        }
        const numeric = toNumericOperands(left, right, expr.line, this.fail.bind(this));
        if (numeric.mode === "double") {
            switch (expr.operator) {
                case "+":
                    return { kind: "double", value: numeric.left + numeric.right };
                case "-":
                    return { kind: "double", value: numeric.left - numeric.right };
                case "*":
                    return { kind: "double", value: numeric.left * numeric.right };
                case "/":
                    return { kind: "double", value: numeric.left / numeric.right };
                default:
                    this.fail(`unsupported binary operator '${expr.operator}'`, expr.line);
            }
        }
        switch (expr.operator) {
            case "+":
                return { kind: "int", value: numeric.left + numeric.right };
            case "-":
                return { kind: "int", value: numeric.left - numeric.right };
            case "*":
                return { kind: "int", value: numeric.left * numeric.right };
            case "/":
                if (numeric.right === 0n)
                    this.fail("division by zero", expr.line);
                return { kind: "int", value: numeric.left / numeric.right };
            case "%":
                if (numeric.right === 0n)
                    this.fail("division by zero", expr.line);
                return { kind: "int", value: numeric.left % numeric.right };
            default:
                this.fail(`unsupported binary operator '${expr.operator}'`, expr.line);
        }
    }
    normalizeShiftAmount(value, line) {
        if (value < 0n)
            this.fail("shift count must be non-negative", line);
        return value;
    }
    tryEvaluatePointerArithmetic(operator, left, right, line) {
        if (operator === "+") {
            if (left.kind === "pointer" && right.kind === "int")
                return this.offsetPointer(left, right.value, line);
            if (left.kind === "int" && right.kind === "pointer")
                return this.offsetPointer(right, left.value, line);
            return null;
        }
        if (operator === "-") {
            if (left.kind === "pointer" && right.kind === "int")
                return this.offsetPointer(left, -right.value, line);
            if (left.kind === "pointer" && right.kind === "pointer") {
                return { kind: "int", value: this.diffPointers(left, right, line) };
            }
            return null;
        }
        return null;
    }
    offsetPointer(pointer, offset, line) {
        if (pointer.target === null)
            this.fail("pointer arithmetic on null pointer", line);
        const target = pointer.target;
        if (target.kind === "array") {
            return {
                kind: "pointer",
                pointeeType: pointer.pointeeType,
                target: {
                    kind: "array",
                    ref: target.ref,
                    index: target.index + Number(offset),
                    type: target.type,
                },
            };
        }
        if (target.kind === "string") {
            return {
                kind: "pointer",
                pointeeType: pointer.pointeeType,
                target: { kind: "string", parent: target.parent, index: target.index + Number(offset) },
            };
        }
        if (offset === 0n)
            return pointer;
        this.fail("pointer arithmetic requires pointer to array/string element", line);
    }
    diffPointers(left, right, line) {
        if (left.target === null || right.target === null) {
            this.fail("pointer subtraction requires non-null pointers", line);
        }
        const l = left.target;
        const r = right.target;
        if (l.kind === "array" && r.kind === "array") {
            if (l.ref !== r.ref)
                this.fail("pointer subtraction requires pointers into the same array", line);
            return BigInt(l.index - r.index);
        }
        if (l.kind === "string" && r.kind === "string") {
            if (!sameLocation(l.parent, r.parent)) {
                this.fail("pointer subtraction requires pointers into the same string", line);
            }
            return BigInt(l.index - r.index);
        }
        this.fail("pointer subtraction requires compatible pointers", line);
    }
    resolveAssignedValue(operator, current, rightValue, line) {
        if (operator === "=") {
            return this.assignWithCurrentType(current, rightValue, line);
        }
        if (current.kind === "pointer") {
            if (operator !== "+=" && operator !== "-=") {
                this.fail("type mismatch: expected numeric", line);
            }
            const delta = this.expectInt(rightValue, line).value;
            return this.offsetPointer(current, operator === "+=" ? delta : -delta, line);
        }
        const left = this.expectInt(current, line);
        const right = this.expectInt(rightValue, line);
        return this.applyCompoundAssign(operator, left.value, right.value, line);
    }
    applyCompoundAssign(operator, left, right, line) {
        switch (operator) {
            case "+=":
                return { kind: "int", value: left + right };
            case "-=":
                return { kind: "int", value: left - right };
            case "*=":
                return { kind: "int", value: left * right };
            case "/=":
                if (right === 0n)
                    this.fail("division by zero", line);
                return { kind: "int", value: left / right };
            case "%=":
                if (right === 0n)
                    this.fail("division by zero", line);
                return { kind: "int", value: left % right };
        }
    }
    findOrInsertMapEntry(mapValue, key, line) {
        const existingIndex = mapValue.entries.findIndex((entry) => compareValues(this.ensureComparableMapKey(entry.key, line), key, "==", line, this.fail.bind(this)));
        if (existingIndex >= 0) {
            return existingIndex;
        }
        const valueType = mapValueType(mapValue.type);
        const nextEntry = {
            key,
            value: this.defaultValueForType(valueType, line),
        };
        mapValue.entries.push(nextEntry);
        mapValue.entries.sort((l, r) => compareSortableValues(this.ensureComparableMapKey(l.key, line), this.ensureComparableMapKey(r.key, line), false, line, this.fail.bind(this)));
        return mapValue.entries.findIndex((entry) => compareValues(this.ensureComparableMapKey(entry.key, line), key, "==", line, this.fail.bind(this)));
    }
    ensureComparableMapKey(value, line) {
        return this.ensureNotVoid(this.ensureInitialized(value, line, "map key"), line);
    }
}

function runProgram(program, input, options = {}) {
    const runner = new Interpreter(program, input, options);
    return runner.run();
}
class Interpreter extends InterpreterEvaluator {
    constructor() {
        super(...arguments);
        this.finalDebugInfo = null;
    }
    run() {
        try {
            for (const fn of this.program.functions) {
                if (this.functions.has(fn.name) || this.templateFunctions.has(fn.name)) {
                    this.fail(`redefinition of function '${fn.name}'`, fn.line);
                }
                if (fn.kind === "TemplateFunctionDecl") {
                    this.templateFunctions.set(fn.name, fn);
                }
                else {
                    this.functions.set(fn.name, fn);
                }
            }
            for (const decl of this.program.globals) {
                this.declareGlobal(decl);
            }
            const main = this.functions.get("main");
            if (main === undefined) {
                this.fail("'main' function is required", 1);
            }
            this.invokeFunction(main, []);
            return {
                status: "done",
                output: this.output,
                error: null,
                debugInfo: this.finalDebugInfo ?? this.buildDebugInfo(),
                stepCount: this.stepCount,
            };
        }
        catch (error) {
            if (error instanceof PauseTrap) {
                return {
                    status: "paused",
                    output: this.output,
                    error: null,
                    debugInfo: error.debugInfo,
                    stepCount: error.stepCount,
                };
            }
            if (error instanceof RuntimeTrap) {
                const runtimeError = toRuntimeError(error);
                return {
                    status: "error",
                    output: this.output,
                    error: runtimeError,
                    debugInfo: this.buildDebugInfo(),
                    stepCount: this.stepCount,
                };
            }
            throw error;
        }
    }
    invokeFunction(fn, args) {
        const previousFunction = this.currentFunction;
        const previousLine = this.currentLine;
        this.currentFunction = fn.name;
        this.currentLine = fn.line;
        this.frameStack.push({ functionName: fn.name, line: fn.line });
        if (fn.params.length !== args.length) {
            this.fail(`too few arguments to function '${fn.name}'`, fn.line);
        }
        this.scopeStack.push(new Map());
        for (let i = 0; i < fn.params.length; i += 1) {
            const param = fn.params[i];
            const arg = args[i];
            if (param === undefined || arg === undefined) {
                this.fail(`too few arguments to function '${fn.name}'`, fn.line);
            }
            if (param.type.kind === "ReferenceType") {
                if (arg.kind !== "reference") {
                    this.fail("reference argument must be an lvalue", param.line);
                }
                this.define(param.name, { kind: "reference", type: param.type, target: arg.target });
                continue;
            }
            if (arg.kind !== "value") {
                this.fail("invalid argument binding", param.line);
            }
            this.define(param.name, this.assertType(param.type, arg.value, param.line));
        }
        try {
            this.executeBlock(fn.body, false);
            this.captureFinalDebugInfo(fn.name);
            this.scopeStack.pop();
            if (this.isVoidType(fn.returnType)) {
                return { kind: "void" };
            }
            if (fn.name === "main") {
                return { kind: "int", value: 0n };
            }
            this.fail("non-void function returned without a value", fn.line);
        }
        catch (signal) {
            if (signal instanceof ReturnSignal) {
                this.captureFinalDebugInfo(fn.name);
            }
            this.scopeStack.pop();
            if (signal instanceof ReturnSignal) {
                if (this.isVoidType(fn.returnType)) {
                    return { kind: "void" };
                }
                return this.assertType(fn.returnType, signal.value, fn.line);
            }
            throw signal;
        }
        finally {
            this.frameStack.pop();
            this.currentFunction = previousFunction;
            this.currentLine = previousLine;
        }
    }
    declareGlobal(decl) {
        if (decl.kind === "VarDecl") {
            const value = decl.initializer === null
                ? this.defaultValueForDeclaredType(decl.type, true, decl.line)
                : this.initializeDeclaredValue(decl.type, decl.initializer, decl.line);
            this.globals.set(decl.name, this.assertType(decl.type, value, decl.line));
            return;
        }
        this.defineArrayDecl(decl, this.globals);
    }
    executeBlock(block, createScope) {
        if (createScope) {
            this.scopeStack.push(new Map());
        }
        try {
            for (const stmt of block.statements) {
                this.executeStatement(stmt);
            }
        }
        finally {
            if (createScope) {
                this.scopeStack.pop();
            }
        }
    }
    executeStatement(stmt) {
        this.step(stmt, "statement");
        try {
        switch (stmt.kind) {
            case "BlockStmt":
                this.executeBlock(stmt, true);
                return;
            case "DeclGroupStmt":
                for (const decl of stmt.declarations) {
                    this.executeStatement(decl);
                }
                return;
            case "VarDecl": {
                const value = stmt.initializer === null
                    ? this.defaultValueForDeclaredType(stmt.type, false, stmt.line)
                    : this.initializeDeclaredValue(stmt.type, stmt.initializer, stmt.line);
                this.define(stmt.name, value);
                return;
            }
            case "ArrayDecl":
                this.defineArrayDecl(stmt, this.currentScope());
                return;
            case "RangeForStmt":
                this.executeRangeFor(stmt);
                return;
            case "IfStmt":
                for (const branch of stmt.branches) {
                    const condition = this.evaluateExpr(branch.condition);
                    if (this.evaluateCondition(condition, branch.condition.line)) {
                        this.executeBlock(branch.thenBlock, true);
                        return;
                    }
                }
                if (stmt.elseBlock !== null) {
                    this.executeBlock(stmt.elseBlock, true);
                }
                return;
            case "WhileStmt":
                while (this.evaluateCondition(this.evaluateExpr(stmt.condition), stmt.condition.line)) {
                    try {
                        this.executeBlock(stmt.body, true);
                    }
                    catch (signal) {
                        if (signal instanceof ContinueSignal) {
                            continue;
                        }
                        if (signal instanceof BreakSignal) {
                            break;
                        }
                        throw signal;
                    }
                }
                return;
            case "ForStmt":
                this.scopeStack.push(new Map());
                try {
                    if (stmt.init.kind === "varDecl") {
                        const initDecl = stmt.init.value;
                        const value = initDecl.initializer === null
                            ? this.defaultValueForDeclaredType(initDecl.type, false, initDecl.line)
                            : this.initializeDeclaredValue(initDecl.type, initDecl.initializer, initDecl.line);
                        this.define(initDecl.name, value);
                    }
                    else if (stmt.init.kind === "declGroup") {
                        for (const initDecl of stmt.init.value) {
                            const value = initDecl.initializer === null
                                ? this.defaultValueForDeclaredType(initDecl.type, false, initDecl.line)
                                : this.initializeDeclaredValue(initDecl.type, initDecl.initializer, initDecl.line);
                            this.define(initDecl.name, value);
                        }
                    }
                    else if (stmt.init.kind === "expr") {
                        this.evaluateExpr(stmt.init.value);
                    }
                    while (stmt.condition === null ||
                        this.evaluateCondition(this.evaluateExpr(stmt.condition), stmt.line)) {
                        try {
                            this.executeBlock(stmt.body, true);
                        }
                        catch (signal) {
                            if (signal instanceof ContinueSignal) {
                                if (stmt.update !== null) {
                                    this.evaluateExpr(stmt.update);
                                }
                                continue;
                            }
                            if (signal instanceof BreakSignal) {
                                break;
                            }
                            throw signal;
                        }
                        if (stmt.update !== null) {
                            this.evaluateExpr(stmt.update);
                        }
                    }
                }
                finally {
                    this.scopeStack.pop();
                }
                return;
            case "ReturnStmt": {
                const value = stmt.value === null ? { kind: "void" } : this.evaluateExpr(stmt.value);
                throw new ReturnSignal(value);
            }
            case "BreakStmt":
                throw new BreakSignal();
            case "ContinueStmt":
                throw new ContinueSignal();
            case "ExprStmt":
                this.evaluateExpr(stmt.expression);
                return;
            case "CoutStmt": {
                const fmt = { fixed: this.coutFixed, precision: this.coutPrecision };
                for (const valueExpr of stmt.values) {
                    if (this.applyIomanipulator(valueExpr, fmt))
                        continue;
                    const value = this.evaluateExpr(valueExpr);
                    this.output.stdout += stringifyValue(this.ensureInitialized(value, valueExpr.line, "value"), fmt);
                }
                return;
            }
            case "CerrStmt": {
                const fmt = { fixed: this.coutFixed, precision: this.coutPrecision };
                for (const valueExpr of stmt.values) {
                    if (this.applyIomanipulator(valueExpr, fmt))
                        continue;
                    const value = this.evaluateExpr(valueExpr);
                    this.output.stderr += stringifyValue(this.ensureInitialized(value, valueExpr.line, "value"), fmt);
                }
                return;
            }
            case "CinStmt":
                for (const target of stmt.targets) {
                    const token = this.inputTokens[this.inputIndex];
                    if (token === undefined) {
                        this.fail("input exhausted", stmt.line);
                    }
                    this.inputIndex += 1;
                    this.assignFromInput(target, token, stmt.line);
                    this.step(target, "expression");
                }
                for (const expr of stmt.trailingExprs) {
                    this.evaluateExpr(expr);
                }
                return;
        }
        }
        finally {
            this.step(stmt, "statement");
        }
    }
    applyIomanipulator(expr, fmt) {
        if (expr.kind === "Identifier" && expr.name === "fixed") {
            this.coutFixed = true;
            fmt.fixed = true;
            return true;
        }
        if (expr.kind === "CallExpr" && expr.callee === "setprecision" && expr.args.length === 1) {
            // biome-ignore lint/style/noNonNullAssertion: length === 1 checked above
            const arg = this.evaluateExpr(expr.args[0]);
            if (arg.kind === "int") {
                this.coutPrecision = Number(arg.value);
                fmt.precision = this.coutPrecision;
            }
            return true;
        }
        return false;
    }
    buildDebugInfo() {
        return buildDebugInfoView(this.currentLine, this.currentExecutionRange, this.frameStack, this.scopeStack, this.globals, this.arrays, this.inputTokens, this.inputIndex, this.serializeScope.bind(this), this.serializeValue.bind(this));
    }
    captureFinalDebugInfo(functionName) {
        // Run-to-end should show the program's final live state.
        // After a normal function returns its frame is gone, so preserving it would
        // show stale locals. main is the only intentional exception because program
        // termination is defined by main finishing.
        if (functionName !== "main") {
            return;
        }
        this.finalDebugInfo = this.buildDebugInfo();
    }
    executeRangeFor(stmt) {
        const iterable = this.getRangeForIterable(stmt.source, stmt.line);
        for (const reference of iterable) {
            this.scopeStack.push(new Map());
            try {
                if (stmt.itemByReference) {
                    this.define(stmt.itemName, reference);
                }
                else {
                    const value = this.readLocation(reference.target, stmt.line);
                    this.define(stmt.itemName, stmt.itemType === null ? value : this.assertType(stmt.itemType, value, stmt.line));
                }
                try {
                    this.executeBlock(stmt.body, false);
                }
                catch (signal) {
                    if (signal instanceof ContinueSignal) {
                        continue;
                    }
                    if (signal instanceof BreakSignal) {
                        break;
                    }
                    throw signal;
                }
            }
            finally {
                this.scopeStack.pop();
            }
        }
    }
    getRangeForIterable(source, line) {
        const value = this.ensureInitialized(this.evaluateExpr(source), line, "value");
        if (value.kind === "object" && value.objectKind === "vector") {
            const elementType = vectorElementType(value.type);
            const store = this.arrays.get(value.ref);
            if (store === undefined) {
                this.fail("invalid array reference", line);
            }
            return store.values.map((_entry, index) => ({
                kind: "reference",
                type: { kind: "ReferenceType", referredType: elementType },
                target: { kind: "array", ref: value.ref, index, type: elementType },
            }));
        }
        if (value.kind === "array") {
            const store = this.arrays.get(value.ref);
            if (store === undefined) {
                this.fail("invalid array reference", line);
            }
            const elementType = isVectorType(store.type)
                ? vectorElementType(store.type)
                : store.type.elementType;
            return store.values.map((_entry, index) => ({
                kind: "reference",
                type: { kind: "ReferenceType", referredType: elementType },
                target: { kind: "array", ref: value.ref, index, type: elementType },
            }));
        }
        if (value.kind === "object" && value.objectKind === "map") {
            if (source.kind !== "Identifier" &&
                source.kind !== "IndexExpr" &&
                source.kind !== "DerefExpr") {
                this.fail("range-based for over map requires an assignable source", line);
            }
            const parent = this.resolveAssignTargetLocation(source, line);
            return value.entries.map((_entry, entryIndex) => ({
                kind: "reference",
                type: {
                    kind: "ReferenceType",
                    referredType: pairType(mapKeyType(value.type), mapValueType(value.type)),
                },
                target: {
                    kind: "object",
                    objectKind: "map",
                    parent,
                    entryIndex,
                    type: pairType(mapKeyType(value.type), mapValueType(value.type)),
                    access: "entry",
                },
            }));
        }
        if (value.kind === "string") {
            if (source.kind !== "Identifier" &&
                source.kind !== "IndexExpr" &&
                source.kind !== "DerefExpr") {
                this.fail("range-based for over string requires an assignable source", line);
            }
            const parent = this.resolveAssignTargetLocation(source, line);
            return Array.from({ length: value.value.length }, (_unused, index) => ({
                kind: "reference",
                type: { kind: "ReferenceType", referredType: { kind: "PrimitiveType", name: "char" } },
                target: { kind: "string", parent, index },
            }));
        }
        this.fail("range-based for requires array, vector, map, or string", line);
    }
    defaultValueForDeclaredType(type, global, line) {
        if (type.kind === "ReferenceType") {
            this.fail("reference variable must be initialized", line);
        }
        if (global) {
            return this.defaultValueForType(type, line);
        }
        if (type.kind === "PointerType") {
            return { kind: "uninitialized", expectedType: type };
        }
        if (type.kind !== "PrimitiveType") {
            return this.defaultValueForType(type, line);
        }
        return uninitializedForType(type);
    }
    initializeDeclaredValue(type, initializer, line) {
        if (initializer.kind === "InitListExpr" && isVectorType(type)) {
            const elemType = vectorElementType(type);
            const values = initializer.elements.map((elem) => this.assertType(elemType, this.evaluateExpr(elem), line));
            return this.allocateVector(type, values);
        }
        if (type.kind === "ReferenceType") {
            if (initializer.kind !== "Identifier" &&
                initializer.kind !== "IndexExpr" &&
                initializer.kind !== "DerefExpr") {
                this.fail("reference initializer must be an lvalue", line);
            }
            return {
                kind: "reference",
                type,
                target: this.resolveAssignTargetLocation(initializer, line),
            };
        }
        return this.assertType(type, this.evaluateExpr(initializer), line);
    }
}
function buildDebugState(result, pauseReason, stepCount) {
    return {
        status: result.status === "done" ? "done" : result.status === "paused" ? "paused" : "error",
        currentLine: result.debugInfo.currentLine,
        callStack: result.debugInfo.callStack,
        output: result.output,
        error: result.error,
        localVars: result.debugInfo.localVars,
        globalVars: result.debugInfo.globalVars,
        arrays: result.debugInfo.arrays,
        watchList: result.debugInfo.watchList,
        input: result.debugInfo.input,
        executionRange: result.debugInfo.executionRange,
        stepCount,
        pauseReason,
    };
}

class BaseParserCore {
    constructor(tokens) {
        this.index = 0;
        this.errors = [];
        this.activeTypeParams = [];
        this.typeAliasMap = new Map();
        this.constValueMap = new Map();
        this.lastTypeWasConst = false;
        this.tokens = tokens;
    }
    consume(kind, message) {
        if (this.match(kind)) {
            return this.previous();
        }
        this.errorAtCurrent(message);
        return null;
    }
    consumeIdentifier(message) {
        return this.consume("identifier", message);
    }
    consumeKeyword(keyword, message) {
        if (this.matchKeyword(keyword)) {
            return true;
        }
        this.errorAtCurrent(message);
        return false;
    }
    consumeSymbol(symbol, message) {
        if (this.matchSymbol(symbol)) {
            return true;
        }
        this.errorAtCurrent(message);
        return false;
    }
    match(kind) {
        if (this.peek().kind !== kind) {
            return false;
        }
        this.advance();
        return true;
    }
    matchSymbol(symbol) {
        if (!this.checkSymbol(symbol)) {
            return false;
        }
        this.advance();
        return true;
    }
    matchAnySymbol(symbols) {
        for (const symbol of symbols) {
            if (this.checkSymbol(symbol)) {
                this.advance();
                return true;
            }
        }
        return false;
    }
    matchKeyword(keyword) {
        if (!this.checkKeyword(keyword)) {
            return false;
        }
        this.advance();
        return true;
    }
    checkSymbol(symbol) {
        const token = this.peek();
        return token.kind === "symbol" && token.text === symbol;
    }
    checkKeyword(keyword) {
        const token = this.peek();
        return token.kind === "keyword" && token.text === keyword;
    }
    checkNextKeyword(keyword) {
        const token = this.tokens[this.index + 1];
        return token?.kind === "keyword" && token.text === keyword;
    }
    advance() {
        if (!this.isAtEnd()) {
            this.index += 1;
        }
        return this.previous();
    }
    previous() {
        return this.tokens[Math.max(0, this.index - 1)];
    }
    rangeFrom(start, end) {
        return {
            line: start.line,
            col: start.col,
            endLine: end.endLine,
            endCol: end.endCol,
        };
    }
    rangeToPrevious(start) {
        return this.rangeFrom(start, this.previous());
    }
    rangeFromNode(start, end) {
        return {
            line: start.line,
            col: start.col,
            endLine: end.endLine,
            endCol: end.endCol,
        };
    }
    peek() {
        return this.tokens[this.index];
    }
    isAtEnd() {
        return this.peek().kind === "eof";
    }
    errorAtCurrent(message) {
        this.errorAt(this.peek(), message);
    }
    errorAt(token, message) {
        this.errors.push({ line: token.line, col: token.col, message });
    }
    synchronizeTopLevel() {
        while (!this.isAtEnd()) {
            if (this.checkTypeStart() || this.checkKeyword("using")) {
                return;
            }
            this.advance();
        }
    }
    synchronizeStatement() {
        while (!this.isAtEnd()) {
            if (this.previous().kind === "symbol" && this.previous().text === ";") {
                return;
            }
            if (this.peek().kind === "symbol" && this.peek().text === "}") {
                return;
            }
            this.advance();
        }
    }
    parseRequiredBlock(errorMessage) {
        if (!this.consumeSymbol("{", errorMessage)) {
            return null;
        }
        const open = this.previous();
        const statements = [];
        while (!this.checkSymbol("}") && !this.isAtEnd()) {
            const stmt = this.parseStatement();
            if (stmt === null) {
                this.synchronizeStatement();
            }
            else {
                statements.push(stmt);
            }
        }
        if (!this.consumeSymbol("}", "expected '}' after block")) {
            return null;
        }
        return {
            kind: "BlockStmt",
            statements,
            ...this.rangeToPrevious(open),
        };
    }
    parseStmtOrBlock() {
        if (this.checkSymbol("{")) {
            return this.parseRequiredBlock("expected block");
        }
        const stmt = this.parseStatement();
        if (stmt === null) {
            return null;
        }
        return {
            kind: "BlockStmt",
            statements: [stmt],
            ...this.rangeFromNode(stmt, stmt),
        };
    }
}

const TYPE_KEYWORDS = new Set(["int", "long", "double", "bool", "char", "string", "void"]);
class BaseParserTypeSupport extends BaseParserCore {
    parseType() {
        this.lastTypeWasConst = this.matchKeyword("const");
        const token = this.peek();
        // Template type params take priority
        if (token.kind === "identifier" &&
            this.activeTypeParams.length > 0 &&
            this.activeTypeParams.includes(token.text)) {
            this.advance();
            return { kind: "NamedType", name: token.text };
        }
        // Resolve type aliases
        if (token.kind === "identifier" && this.typeAliasMap.has(token.text)) {
            this.advance();
            return this.typeAliasMap.get(token.text);
        }
        const templateType = this.parseTemplateInstanceType();
        if (templateType !== null) {
            return templateType;
        }
        return this.parsePrimitiveType();
    }
    parseTypeSpecifier() {
        return this.parseType();
    }
    parsePrimitiveType() {
        if (this.matchKeyword("int")) {
            return primitiveType("int");
        }
        if (this.matchKeyword("bool")) {
            return primitiveType("bool");
        }
        if (this.matchKeyword("char")) {
            return primitiveType("char");
        }
        if (this.matchKeyword("double")) {
            return primitiveType("double");
        }
        if (this.matchKeyword("string")) {
            return primitiveType("string");
        }
        if (this.matchKeyword("void")) {
            return primitiveType("void");
        }
        if (this.matchKeyword("long")) {
            if (this.matchKeyword("long")) {
                return primitiveType("long long");
            }
            this.errorAtCurrent("expected 'long' after 'long'");
            return null;
        }
        this.errorAtCurrent("expected type name");
        return null;
    }
    peekPrimitiveTypeKeyword() {
        const token = this.peek();
        return token.kind === "keyword" && TYPE_KEYWORDS.has(token.text);
    }
    checkTypeStart() {
        if (this.checkKeyword("const"))
            return true;
        if (this.peekPrimitiveTypeKeyword() || this.peekTemplateTypeName() !== null)
            return true;
        const token = this.peek();
        if (token.kind === "identifier") {
            if (this.activeTypeParams.length > 0 && this.activeTypeParams.includes(token.text))
                return true;
            if (this.typeAliasMap.has(token.text))
                return true;
        }
        return false;
    }
    checkTypeStartWithParams(typeParams) {
        if (this.checkTypeStart())
            return true;
        const token = this.peek();
        return token.kind === "identifier" && typeParams.includes(token.text);
    }
    parseTypeWithParams(typeParams) {
        const token = this.peek();
        if (token.kind === "identifier" && typeParams.includes(token.text)) {
            this.advance();
            return { kind: "NamedType", name: token.text };
        }
        return this.parseType();
    }
    wrapArrayDimensions(type, dimensions) {
        let wrapped = type;
        for (let i = 0; i < dimensions; i += 1) {
            wrapped = arrayType(wrapped);
        }
        return wrapped;
    }
    isVoidTypeNode(type) {
        if (isPrimitiveType(type)) {
            return type.name === "void";
        }
        if (type.kind === "PointerType") {
            return this.isVoidTypeNode(type.pointeeType);
        }
        if (type.kind === "ReferenceType") {
            return this.isVoidTypeNode(type.referredType);
        }
        if (isTemplateInstanceType(type)) {
            return type.templateArgs.some((templateArg) => this.isVoidTypeNode(templateArg));
        }
        if (type.kind === "ArrayType") {
            return this.isVoidTypeNode(type.elementType);
        }
        return false;
    }
    consumeTypeClose(message) {
        this.splitShiftCloseToken();
        return this.consumeSymbol(">", message);
    }
    splitShiftCloseToken() {
        const token = this.peek();
        if (token.kind !== "symbol" || token.text !== ">>") {
            return;
        }
        this.tokens.splice(this.index, 1, { ...token, text: ">", endCol: token.col + 1 }, { ...token, col: token.col + 1, endCol: token.endCol, text: ">" });
    }
    parseNamedDeclarator(baseType, options) {
        let declaredType = baseType;
        while (this.matchSymbol("*")) {
            declaredType = pointerType(declaredType);
        }
        if (this.matchSymbol("&")) {
            declaredType = referenceType(declaredType);
        }
        const nameToken = this.consumeIdentifier("expected variable name");
        if (nameToken === null) {
            return null;
        }
        const dimensions = this.checkSymbol("[")
            ? this.parseArrayDimensions(options.allowUnsizedArrays ? "parameter" : "array", !options.allowUnsizedArrays)
            : [];
        if (dimensions === null) {
            return null;
        }
        return { nameToken, type: declaredType, dimensions };
    }
    peekTemplateTypeName() {
        const token = this.peek();
        const next = this.tokens[this.index + 1];
        if ((token.kind === "identifier" || token.kind === "keyword") &&
            next?.kind === "symbol" &&
            next.text === "<" &&
            !this.isTemplateCallLikeSequence()) {
            return token.text;
        }
        return null;
    }
    isTemplateCallLikeSequence() {
        let depth = 0;
        let cursor = this.index + 1;
        while (cursor < this.tokens.length) {
            const token = this.tokens[cursor];
            if (token === undefined) {
                return false;
            }
            if (token.kind === "symbol") {
                if (token.text === "<") {
                    depth += 1;
                }
                else if (token.text === ">>") {
                    depth -= 2;
                }
                else if (token.text === ">") {
                    depth -= 1;
                }
                if (depth <= 0) {
                    const after = this.tokens[cursor + 1];
                    return after?.kind === "symbol" && after.text === "(";
                }
            }
            cursor += 1;
        }
        return false;
    }
    parseTemplateInstanceType() {
        const templateTypeName = this.peekTemplateTypeName();
        if (templateTypeName === null) {
            return null;
        }
        this.advance();
        if (!this.consumeSymbol("<", `expected '<' after ${templateTypeName}`)) {
            return null;
        }
        const templateArgs = this.parseTemplateTypeArguments(templateTypeName);
        if (templateArgs === null) {
            return null;
        }
        if (!this.consumeTypeClose(`expected '>' after ${templateTypeName} type`)) {
            return null;
        }
        return templateInstanceType({ kind: "NamedType", name: templateTypeName }, templateArgs);
    }
    parseTemplateTypeArguments(templateName) {
        const templateArgs = [];
        while (true) {
            const templateArg = this.parseType();
            if (templateArg === null) {
                return null;
            }
            if (this.isVoidTypeNode(templateArg)) {
                this.errorAtCurrent(`${templateName} template argument cannot be void`);
                return null;
            }
            templateArgs.push(templateArg);
            this.splitShiftCloseToken();
            if (this.checkSymbol(">")) {
                break;
            }
            if (!this.consumeSymbol(",", `expected ',' in ${templateName} type`)) {
                return null;
            }
        }
        if (templateArgs.length === 0) {
            this.errorAtCurrent(`${templateName} must have at least one template argument`);
            return null;
        }
        return templateArgs;
    }
    parseArrayDimensions(contextName, requireSize) {
        const dimensions = [];
        while (this.matchSymbol("[")) {
            if (this.checkSymbol("]")) {
                if (requireSize) {
                    this.errorAtCurrent(`expected ${contextName} size integer literal`);
                    return null;
                }
                this.advance();
                dimensions.push(0n);
                continue;
            }
            if (this.peek().kind === "identifier") {
                const idToken = this.advance();
                const constVal = this.constValueMap.get(idToken.text);
                if (constVal === undefined) {
                    this.errorAt(idToken, `'${idToken.text}' is not a known integer constant`);
                    return null;
                }
                dimensions.push(constVal);
            }
            else {
                const sizeToken = this.consume("number", `expected ${contextName} size integer literal`);
                if (sizeToken === null) {
                    return null;
                }
                dimensions.push(BigInt(sizeToken.text));
            }
            if (!this.consumeSymbol("]", "expected ']' after array size")) {
                return null;
            }
        }
        return dimensions;
    }
}

class BaseParserSupport extends BaseParserTypeSupport {
    parseForInit() {
        if (this.checkSymbol(";")) {
            this.advance();
            return { kind: "none" };
        }
        if (this.checkTypeStart()) {
            const decls = this.parseVarDeclListNoSemicolon();
            if (decls === null || decls.length === 0) {
                return { kind: "none" };
            }
            if (!this.consumeSymbol(";", "expected ';' after for initializer declaration")) {
                return { kind: "none" };
            }
            if (decls.length === 1) {
                return { kind: "varDecl", value: decls[0] };
            }
            return { kind: "declGroup", value: decls };
        }
        const value = this.parseExpression();
        if (!this.consumeSymbol(";", "expected ';' after for initializer")) {
            return { kind: "none" };
        }
        return { kind: "expr", value };
    }
    parseVarDeclNoSemicolon() {
        const type = this.parsePrimitiveType();
        if (type === null) {
            return null;
        }
        return this.parseSingleVarDeclaratorFromBaseType(type);
    }
    parseVarDeclListNoSemicolon() {
        const type = this.parseType();
        if (type === null || type.kind !== "PrimitiveType") {
            return null;
        }
        return this.parseVarDeclaratorList(type);
    }
    parseDeclarationList(type) {
        const declarations = this.parseDeclaratorList(type);
        if (declarations === null) {
            return null;
        }
        if (!this.consumeSymbol(";", "expected ';' after declaration")) {
            return null;
        }
        return declarations;
    }
    parseDeclaratorList(type) {
        const declarations = [];
        const first = this.parseSingleDeclarator(type);
        if (first === null) {
            return null;
        }
        declarations.push(first);
        while (this.matchSymbol(",")) {
            const next = this.parseSingleDeclarator(type);
            if (next === null) {
                return null;
            }
            declarations.push(next);
        }
        return declarations;
    }
    parseVarDeclaratorList(type) {
        const declarations = [];
        const first = this.parseSingleVarDeclaratorFromBaseType(type);
        if (first === null) {
            return null;
        }
        declarations.push(first);
        while (this.matchSymbol(",")) {
            const next = this.parseSingleVarDeclaratorFromBaseType(type);
            if (next === null) {
                return null;
            }
            declarations.push(next);
        }
        return declarations;
    }
    parseSingleDeclarator(type) {
        const declarator = this.parseNamedDeclarator(type, { allowUnsizedArrays: false });
        if (declarator === null) {
            return null;
        }
        if (declarator.dimensions.length > 0) {
            return this.finishArrayDecl(declarator.type, declarator.nameToken, declarator.dimensions, false);
        }
        return this.parseSingleVarDeclarator(declarator.type, declarator.nameToken);
    }
    parseSingleVarDeclarator(type, nameToken) {
        let initializer = null;
        if (this.matchSymbol("=")) {
            if (isVectorType(type) && this.checkSymbol("{")) {
                initializer = this.parseInitListExpr();
            }
            else {
                initializer = this.parseExpression();
            }
        }
        else if (isTemplateInstanceType(type) && this.checkSymbol("(")) {
            initializer = this.parseTemplateConstructorCall(type, nameToken);
            if (initializer === null) {
                return null;
            }
        }
        // Track compile-time integer constants for array dimension resolution
        if (this.lastTypeWasConst &&
            isPrimitiveType(type) &&
            (type.name === "int" || type.name === "long long") &&
            initializer !== null &&
            initializer.kind === "Literal" &&
            typeof initializer.value === "bigint") {
            this.constValueMap.set(nameToken.text, initializer.value);
        }
        return {
            kind: "VarDecl",
            type,
            name: nameToken.text,
            initializer,
            ...(initializer === null
                ? this.rangeFrom(nameToken, nameToken)
                : this.rangeFromNode(nameToken, initializer)),
        };
    }
    parseInitListExpr() {
        const open = this.peek();
        this.consumeSymbol("{", "expected '{'");
        const elements = [];
        if (!this.checkSymbol("}")) {
            elements.push(this.parseExpression());
            while (this.matchSymbol(",")) {
                if (this.checkSymbol("}"))
                    break;
                elements.push(this.parseExpression());
            }
        }
        const close = this.previous();
        this.consumeSymbol("}", "expected '}'");
        return {
            kind: "InitListExpr",
            elements,
            line: open.line,
            col: open.col,
            endLine: close.line,
            endCol: close.col + close.text.length,
        };
    }
    finishArrayDecl(type, nameToken, dimensions, consumeTerminator = true) {
        if (this.isVoidTypeNode(type)) {
            this.errorAt(nameToken, "array element type cannot be void");
            return null;
        }
        if (dimensions.length === 0) {
            this.errorAt(nameToken, "expected array size integer literal");
            return null;
        }
        const initializers = [];
        if (this.matchSymbol("=")) {
            if (!this.consumeSymbol("{", "expected '{' for array initializer")) {
                return null;
            }
            if (!this.checkSymbol("}")) {
                while (true) {
                    initializers.push(this.parseExpression());
                    if (!this.matchSymbol(",")) {
                        break;
                    }
                }
            }
            if (!this.consumeSymbol("}", "expected '}' after array initializer")) {
                return null;
            }
        }
        if (consumeTerminator && !this.consumeSymbol(";", "expected ';' after array declaration")) {
            return null;
        }
        return {
            kind: "ArrayDecl",
            type: this.wrapArrayDimensions(type, dimensions.length),
            name: nameToken.text,
            dimensions,
            initializers,
            ...this.rangeToPrevious(nameToken),
        };
    }
    parseTemplateConstructorCall(type, nameToken) {
        if (!isTemplateInstanceType(type) ||
            !this.consumeSymbol("(", "expected '(' after constructor")) {
            return null;
        }
        const args = [];
        if (!this.matchSymbol(")")) {
            while (true) {
                args.push(this.parseExpression());
                if (this.matchSymbol(")")) {
                    break;
                }
                if (!this.consumeSymbol(",", "expected ',' or ')' in constructor argument list")) {
                    return null;
                }
            }
        }
        const templateArgs = type.templateArgs.map((templateArg) => ({
            kind: "TypeTemplateArg",
            type: templateArg,
        }));
        const callee = {
            kind: "TemplateIdExpr",
            template: type.template.name,
            templateArgs,
            line: nameToken.line,
            col: nameToken.col,
            endLine: this.previous().endLine,
            endCol: this.previous().endCol,
        };
        return {
            kind: "TemplateCallExpr",
            callee,
            args,
            ...this.rangeToPrevious(nameToken),
        };
    }
    parseParams() {
        const params = [];
        if (this.matchSymbol(")")) {
            return params;
        }
        while (true) {
            const type = this.parseTypeSpecifier();
            if (type === null) {
                break;
            }
            const declarator = this.parseNamedDeclarator(type, { allowUnsizedArrays: true });
            if (declarator === null) {
                break;
            }
            const paramType = declarator.dimensions.length > 0
                ? this.wrapArrayDimensions(declarator.type, declarator.dimensions.length)
                : declarator.type;
            params.push({
                kind: "Param",
                type: paramType,
                name: declarator.nameToken.text,
                ...this.rangeToPrevious(declarator.nameToken),
            });
            if (this.matchSymbol(")")) {
                return params;
            }
            if (!this.consumeSymbol(",", "expected ',' or ')' after parameter")) {
                break;
            }
        }
        this.consumeSymbol(")", "expected ')' after parameter list");
        return params;
    }
    isUnsupportedTemplateTypeDeclarationStart() {
        const token = this.peek();
        if (token.kind !== "identifier" || getUnsupportedTemplateTypeSpec(token.text) === null) {
            return false;
        }
        const next = this.tokens[this.index + 1];
        return next?.kind === "symbol" && next.text === "<";
    }
    parseRangeForStatement(forToken) {
        const binding = this.parseRangeForBinding();
        if (binding === null) {
            return null;
        }
        if (!this.consumeSymbol(":", "expected ':' in range-based for")) {
            return null;
        }
        const source = this.parseExpression();
        if (!this.consumeSymbol(")", "expected ')' after range-based for")) {
            return null;
        }
        const body = this.parseStmtOrBlock();
        if (body === null) {
            return null;
        }
        return {
            kind: "RangeForStmt",
            itemName: binding.name,
            itemType: binding.type,
            itemByReference: binding.byReference,
            source,
            body,
            ...this.rangeFromNode(forToken, body),
        };
    }
    isRangeForClause() {
        let depth = 0;
        for (let cursor = this.index; cursor < this.tokens.length; cursor += 1) {
            const token = this.tokens[cursor];
            if (token === undefined || token.kind === "eof") {
                return false;
            }
            if (token.kind !== "symbol") {
                continue;
            }
            if (token.text === "(" || token.text === "[" || token.text === "{") {
                depth += 1;
                continue;
            }
            if (token.text === ")" || token.text === "]" || token.text === "}") {
                if (depth === 0 && token.text === ")") {
                    return false;
                }
                depth = Math.max(0, depth - 1);
                continue;
            }
            if (depth === 0 && token.text === ":") {
                return true;
            }
            if (depth === 0 && token.text === ";") {
                return false;
            }
        }
        return false;
    }
    parseSingleVarDeclaratorFromBaseType(type) {
        const declarator = this.parseNamedDeclarator(type, { allowUnsizedArrays: false });
        if (declarator === null) {
            return null;
        }
        if (declarator.dimensions.length > 0) {
            this.errorAt(declarator.nameToken, "for-loop initializer variable cannot be array");
            return null;
        }
        return this.parseSingleVarDeclarator(declarator.type, declarator.nameToken);
    }
    parseRangeForBinding() {
        if (this.matchKeyword("auto")) {
            const byReference = this.matchSymbol("&");
            if (this.checkSymbol("[")) {
                this.errorAtCurrent("this feature is not supported in this interpreter");
                return null;
            }
            const nameToken = this.consumeIdentifier("expected loop variable name");
            if (nameToken === null) {
                return null;
            }
            return { name: nameToken.text, type: null, byReference };
        }
        const baseType = this.parseTypeSpecifier();
        if (baseType === null) {
            return null;
        }
        const declarator = this.parseNamedDeclarator(baseType, { allowUnsizedArrays: true });
        if (declarator === null) {
            return null;
        }
        if (declarator.dimensions.length > 0) {
            this.errorAt(declarator.nameToken, "range-based for variable cannot be array");
            return null;
        }
        return {
            name: declarator.nameToken.text,
            type: declarator.type.kind === "ReferenceType" ? declarator.type.referredType : declarator.type,
            byReference: declarator.type.kind === "ReferenceType",
        };
    }
}
function isAssignTarget(expr) {
    return (expr.kind === "Identifier" ||
        expr.kind === "IndexExpr" ||
        expr.kind === "DerefExpr" ||
        expr.kind === "MemberAccessExpr" ||
        isTupleGetTemplateCall(expr));
}

class BaseParser extends BaseParserSupport {
    parseStatement() {
        if (this.checkSymbol("{")) {
            return this.parseRequiredBlock("expected block");
        }
        // Handle using declarations inside function bodies
        if (this.checkKeyword("using")) {
            this.advance();
            const next = this.peek();
            const afterNext = this.tokens[this.index + 1];
            if (next.kind === "identifier" && afterNext?.kind === "symbol" && afterNext.text === "=") {
                const aliasName = next.text;
                this.advance(); // name
                this.advance(); // =
                const aliasedType = this.parseType();
                if (aliasedType !== null) {
                    this.typeAliasMap.set(aliasName, aliasedType);
                }
                this.consumeSymbol(";", "expected ';' after using declaration");
            }
            else {
                // using namespace ...; — skip
                while (!this.checkSymbol(";") && !this.isAtEnd())
                    this.advance();
                this.matchSymbol(";");
            }
            return this.parseStatement();
        }
        if (this.checkTypeStart()) {
            const type = this.parseTypeSpecifier();
            if (type === null) {
                return null;
            }
            const declarations = this.parseDeclarationList(type);
            if (declarations === null) {
                return null;
            }
            if (declarations.length === 1) {
                return declarations[0];
            }
            const first = declarations[0];
            const group = {
                kind: "DeclGroupStmt",
                declarations,
                ...this.rangeFromNode(first, declarations[declarations.length - 1]),
            };
            return group;
        }
        if (this.matchKeyword("if")) {
            const ifToken = this.previous();
            if (!this.consumeSymbol("(", "expected '(' after if")) {
                return null;
            }
            const condition = this.parseExpression();
            if (!this.consumeSymbol(")", "expected ')' after if condition")) {
                return null;
            }
            const thenBlock = this.parseStmtOrBlock();
            if (thenBlock === null) {
                return null;
            }
            const branches = [
                { condition, thenBlock },
            ];
            let elseBlock = null;
            while (this.checkKeyword("else") && this.checkNextKeyword("if")) {
                this.advance();
                this.advance();
                if (!this.consumeSymbol("(", "expected '(' after else if")) {
                    return null;
                }
                const elseIfCondition = this.parseExpression();
                if (!this.consumeSymbol(")", "expected ')' after else-if condition")) {
                    return null;
                }
                const elseIfBlock = this.parseStmtOrBlock();
                if (elseIfBlock === null) {
                    return null;
                }
                branches.push({ condition: elseIfCondition, thenBlock: elseIfBlock });
            }
            if (this.matchKeyword("else")) {
                elseBlock = this.parseStmtOrBlock();
                if (elseBlock === null) {
                    return null;
                }
            }
            return {
                kind: "IfStmt",
                branches,
                elseBlock,
                ...(elseBlock === null
                    ? this.rangeFromNode(ifToken, thenBlock)
                    : this.rangeFromNode(ifToken, elseBlock)),
            };
        }
        if (this.matchKeyword("while")) {
            const whileToken = this.previous();
            if (!this.consumeSymbol("(", "expected '(' after while")) {
                return null;
            }
            const condition = this.parseExpression();
            if (!this.consumeSymbol(")", "expected ')' after while condition")) {
                return null;
            }
            const body = this.parseStmtOrBlock();
            if (body === null) {
                return null;
            }
            return {
                kind: "WhileStmt",
                condition,
                body,
                ...this.rangeFromNode(whileToken, body),
            };
        }
        if (this.matchKeyword("for")) {
            const forToken = this.previous();
            if (!this.consumeSymbol("(", "expected '(' after for")) {
                return null;
            }
            if (this.isRangeForClause()) {
                return this.parseRangeForStatement(forToken);
            }
            const init = this.parseForInit();
            const condition = this.checkSymbol(";") ? null : this.parseExpression();
            if (!this.consumeSymbol(";", "expected ';' after for condition")) {
                return null;
            }
            const update = this.checkSymbol(")") ? null : this.parseExpression();
            if (!this.consumeSymbol(")", "expected ')' after for clause")) {
                return null;
            }
            const body = this.parseStmtOrBlock();
            if (body === null) {
                return null;
            }
            return {
                kind: "ForStmt",
                init,
                condition,
                update,
                body,
                ...this.rangeFromNode(forToken, body),
            };
        }
        if (this.matchKeyword("return")) {
            const returnToken = this.previous();
            const value = this.checkSymbol(";") ? null : this.parseExpression();
            if (!this.consumeSymbol(";", "expected ';' after return")) {
                return null;
            }
            return {
                kind: "ReturnStmt",
                value,
                ...this.rangeToPrevious(returnToken),
            };
        }
        if (this.matchKeyword("break")) {
            const breakToken = this.previous();
            if (!this.consumeSymbol(";", "expected ';' after break")) {
                return null;
            }
            return { kind: "BreakStmt", ...this.rangeToPrevious(breakToken) };
        }
        if (this.matchKeyword("continue")) {
            const continueToken = this.previous();
            if (!this.consumeSymbol(";", "expected ';' after continue")) {
                return null;
            }
            return { kind: "ContinueStmt", ...this.rangeToPrevious(continueToken) };
        }
        if (this.matchKeyword("cout")) {
            const token = this.previous();
            const values = this.parseShiftExprList("<<", "expected '<<' followed by expression in cout");
            if (values === null) {
                return null;
            }
            if (!this.consumeSymbol(";", "expected ';' after cout statement")) {
                return null;
            }
            return { kind: "CoutStmt", values, ...this.rangeToPrevious(token) };
        }
        if (this.matchKeyword("cerr")) {
            const token = this.previous();
            const values = this.parseShiftExprList("<<", "expected '<<' followed by expression in cerr");
            if (values === null) {
                return null;
            }
            if (!this.consumeSymbol(";", "expected ';' after cerr statement")) {
                return null;
            }
            return { kind: "CerrStmt", values, ...this.rangeToPrevious(token) };
        }
        if (this.matchKeyword("cin")) {
            const token = this.previous();
            const parsedTargets = this.parseShiftExprList(">>", "expected '>>' in cin statement");
            if (parsedTargets === null) {
                return null;
            }
            const targets = [];
            for (const expr of parsedTargets) {
                if (!isAssignTarget(expr)) {
                    this.errorAtCurrent("cin target must be an lvalue");
                    return null;
                }
                targets.push(expr);
            }
            const trailingExprs = [];
            while (this.matchSymbol(",")) {
                trailingExprs.push(this.parseExpression());
            }
            if (!this.consumeSymbol(";", "expected ';' after cin statement")) {
                return null;
            }
            return { kind: "CinStmt", targets, trailingExprs, ...this.rangeToPrevious(token) };
        }
        if (this.isUnsupportedTemplateTypeDeclarationStart()) {
            this.errorAtCurrent("this feature is not supported in this interpreter");
            return null;
        }
        const expression = this.parseExpression();
        if (!this.consumeSymbol(";", "expected ';' after expression")) {
            return null;
        }
        return {
            kind: "ExprStmt",
            expression,
            ...this.rangeFromNode(expression, this.previous()),
        };
    }
}
function tokensStart(tokens) {
    const first = tokens[0];
    if (first === undefined) {
        return { line: 1, col: 1 };
    }
    return { line: first.line, col: first.col };
}

class ExpressionParser extends BaseParser {
    parseExpression() {
        return this.parseAssignment();
    }
    parseShiftExprList(symbol, message) {
        const values = [];
        if (!this.consumeSymbol(symbol, message || `expected '${symbol}'`)) {
            return null;
        }
        while (true) {
            const endIndex = this.findStreamOperandEnd(symbol);
            if (endIndex === this.index) {
                this.errorAtCurrent(`expected expression after '${symbol}'`);
                return null;
            }
            const segment = this.tokens.slice(this.index, endIndex);
            const eof = this.tokens[endIndex] ??
                this.tokens[this.tokens.length - 1] ?? {
                line: 1,
                col: 1,
                endLine: 1,
                endCol: 1,
            };
            const segmentParser = new StreamOperandParser([
                ...segment,
                {
                    kind: "eof",
                    text: "<eof>",
                    line: eof.line,
                    col: eof.col,
                    endLine: eof.endLine,
                    endCol: eof.endCol,
                },
            ], this.activeTypeParams);
            const parsed = segmentParser.parseOperand();
            if (parsed === null) {
                this.errors.push(...segmentParser.getErrors());
                return null;
            }
            values.push(parsed);
            this.index = endIndex;
            if (!this.matchSymbol(symbol)) {
                break;
            }
        }
        return values;
    }
    parseAssignment() {
        const left = this.parseConditional();
        if (this.matchAnySymbol(["=", "+=", "-=", "*=", "/=", "%="])) {
            const opToken = this.previous();
            if (!isAssignTarget(left)) {
                this.errorAt(opToken, "left side of assignment must be an lvalue");
                return left;
            }
            const value = this.parseAssignment();
            const node = {
                kind: "AssignExpr",
                operator: opToken.text,
                target: left,
                value,
                ...this.rangeFromNode(left, value),
            };
            return node;
        }
        return left;
    }
    parseConditional() {
        const condition = this.parseLogicalOr();
        if (!this.matchSymbol("?")) {
            return condition;
        }
        const thenExpr = this.parseAssignment();
        if (!this.consumeSymbol(":", "expected ':' in conditional expression")) {
            return condition;
        }
        const elseExpr = this.parseConditional();
        const node = {
            kind: "ConditionalExpr",
            condition,
            thenExpr,
            elseExpr,
            resolvedType: null,
            ...this.rangeFromNode(condition, elseExpr),
        };
        return node;
    }
    parseLogicalOr() {
        return this.parseLeftAssociative(() => this.parseLogicalAnd(), ["||"]);
    }
    parseLogicalAnd() {
        return this.parseLeftAssociative(() => this.parseBitwiseOr(), ["&&"]);
    }
    parseBitwiseOr() {
        return this.parseLeftAssociative(() => this.parseBitwiseXor(), ["|"]);
    }
    parseBitwiseXor() {
        return this.parseLeftAssociative(() => this.parseBitwiseAnd(), ["^"]);
    }
    parseBitwiseAnd() {
        return this.parseLeftAssociative(() => this.parseEquality(), ["&"]);
    }
    parseEquality() {
        return this.parseLeftAssociative(() => this.parseRelational(), ["==", "!="]);
    }
    parseRelational() {
        return this.parseLeftAssociative(() => this.parseShift(), ["<", "<=", ">", ">="]);
    }
    parseShift() {
        return this.parseLeftAssociative(() => this.parseAdditive(), ["<<", ">>"]);
    }
    parseAdditive() {
        return this.parseLeftAssociative(() => this.parseMultiplicative(), ["+", "-"]);
    }
    parseMultiplicative() {
        return this.parseLeftAssociative(() => this.parseUnary(), ["*", "/", "%"]);
    }
    parseUnary() {
        if (this.matchAnySymbol(["!", "-", "~", "++", "--"])) {
            const op = this.previous();
            const operand = this.parseUnary();
            const node = {
                kind: "UnaryExpr",
                operator: op.text,
                operand,
                isPostfix: false,
                ...this.rangeFromNode(op, operand),
            };
            return node;
        }
        if (this.matchSymbol("&")) {
            const operator = this.previous();
            const operand = this.parseUnary();
            if (!isAssignTarget(operand)) {
                this.errorAt(operator, "address-of operand must be an lvalue");
                return operand;
            }
            const node = {
                kind: "AddressOfExpr",
                target: operand,
                ...this.rangeFromNode(operator, operand),
            };
            return node;
        }
        if (this.matchSymbol("*")) {
            const operator = this.previous();
            const pointer = this.parseUnary();
            const node = {
                kind: "DerefExpr",
                pointer,
                ...this.rangeFromNode(operator, pointer),
            };
            return node;
        }
        if (this.looksLikeCStyleCast()) {
            const startTok = this.peek();
            this.advance(); // consume `(`
            const castType = this.parsePrimitiveType();
            if (castType === null) {
                return this.parsePostfix();
            }
            this.consumeSymbol(")", "expected ')' after type in cast");
            const operand = this.parseUnary();
            const node = {
                kind: "CastExpr",
                castType,
                operand,
                ...this.rangeFromNode(startTok, operand),
            };
            return node;
        }
        return this.parsePostfix();
    }
    looksLikeCStyleCast() {
        const open = this.tokens[this.index];
        if (open?.kind !== "symbol" || open.text !== "(")
            return false;
        let cursor = this.index + 1;
        const PRIM_TYPES = new Set(["int", "double", "bool", "char", "string", "void"]);
        const token = this.tokens[cursor];
        if (!token)
            return false;
        if (token.kind === "keyword" && token.text === "long") {
            const next = this.tokens[cursor + 1];
            if (next?.kind !== "keyword" || next.text !== "long")
                return false;
            cursor += 2;
        }
        else if (token.kind === "keyword" && PRIM_TYPES.has(token.text)) {
            cursor++;
        }
        else {
            return false;
        }
        const close = this.tokens[cursor];
        return close?.kind === "symbol" && close.text === ")";
    }
    parsePostfix() {
        const base = this.parsePrimary();
        if (base === null) {
            const token = this.peek();
            this.errorAt(token, "expected expression");
            return {
                kind: "Literal",
                valueType: "int",
                value: 0n,
                ...this.rangeFrom(token, token),
            };
        }
        let expr = base;
        while (true) {
            if (this.matchSymbol("(")) {
                const args = [];
                if (!this.matchSymbol(")")) {
                    while (true) {
                        args.push(this.parseExpression());
                        if (this.matchSymbol(")")) {
                            break;
                        }
                        if (!this.consumeSymbol(",", "expected ',' or ')' in argument list")) {
                            break;
                        }
                    }
                }
                if (expr.kind !== "Identifier" && expr.kind !== "TemplateIdExpr") {
                    this.errorAt(this.previous(), "invalid function call target");
                    break;
                }
                expr =
                    expr.kind === "Identifier"
                        ? {
                            kind: "CallExpr",
                            callee: expr.name,
                            args,
                            ...this.rangeToPrevious(expr),
                        }
                        : {
                            kind: "TemplateCallExpr",
                            callee: expr,
                            args,
                            ...this.rangeToPrevious(expr),
                        };
                continue;
            }
            if (this.matchSymbol("[")) {
                const index = this.parseExpression();
                if (!this.consumeSymbol("]", "expected ']' after index expression")) {
                    break;
                }
                expr = {
                    kind: "IndexExpr",
                    target: expr,
                    index,
                    ...this.rangeToPrevious(expr),
                };
                continue;
            }
            if (this.matchSymbol(".")) {
                const methodToken = this.consumeIdentifier("expected method name after '.'");
                if (methodToken === null) {
                    break;
                }
                if (this.matchSymbol("(")) {
                    const args = [];
                    if (!this.matchSymbol(")")) {
                        while (true) {
                            args.push(this.parseExpression());
                            if (this.matchSymbol(")")) {
                                break;
                            }
                            if (!this.consumeSymbol(",", "expected ',' or ')' in argument list")) {
                                break;
                            }
                        }
                    }
                    expr = {
                        kind: "MethodCallExpr",
                        receiver: expr,
                        method: methodToken.text,
                        args,
                        ...this.rangeToPrevious(expr),
                    };
                    continue;
                }
                expr = {
                    kind: "MemberAccessExpr",
                    receiver: expr,
                    member: methodToken.text,
                    ...this.rangeToPrevious(expr),
                };
                continue;
            }
            if (this.matchAnySymbol(["++", "--"])) {
                const op = this.previous();
                expr = {
                    kind: "UnaryExpr",
                    operator: op.text,
                    operand: expr,
                    isPostfix: true,
                    ...this.rangeToPrevious(expr),
                };
                continue;
            }
            break;
        }
        return expr;
    }
    parsePrimary() {
        const templateId = this.parseTemplateIdExpr();
        if (templateId !== null) {
            return templateId;
        }
        // Functional cast: type(expr) for single-keyword numeric types
        const FUNCTIONAL_CAST_TYPES = new Set(["int", "double", "bool", "char"]);
        const peekTok = this.peek();
        if (peekTok.kind === "keyword" && FUNCTIONAL_CAST_TYPES.has(peekTok.text)) {
            const next = this.tokens[this.index + 1];
            if (next?.kind === "symbol" && next.text === "(") {
                const startTok = peekTok;
                const castType = this.parsePrimitiveType();
                if (castType !== null) {
                    this.consumeSymbol("(", "expected '('");
                    const operand = this.parseExpression();
                    this.consumeSymbol(")", "expected ')' after cast operand");
                    const node = {
                        kind: "CastExpr",
                        castType,
                        operand,
                        ...this.rangeToPrevious(startTok),
                    };
                    return node;
                }
            }
        }
        if (this.match("number")) {
            const t = this.previous();
            if (/[.eE]/.test(t.text)) {
                return {
                    kind: "Literal",
                    valueType: "double",
                    value: Number(t.text),
                    ...this.rangeFrom(t, t),
                };
            }
            return {
                kind: "Literal",
                valueType: "int",
                value: BigInt(t.text),
                ...this.rangeFrom(t, t),
            };
        }
        if (this.match("string")) {
            const t = this.previous();
            return {
                kind: "Literal",
                valueType: "string",
                value: t.text,
                ...this.rangeFrom(t, t),
            };
        }
        if (this.match("char")) {
            const t = this.previous();
            return {
                kind: "Literal",
                valueType: "char",
                value: t.text,
                ...this.rangeFrom(t, t),
            };
        }
        if (this.matchKeyword("true") || this.matchKeyword("false")) {
            const t = this.previous();
            return {
                kind: "Literal",
                valueType: "bool",
                value: t.text === "true",
                ...this.rangeFrom(t, t),
            };
        }
        if (this.matchKeyword("endl")) {
            const t = this.previous();
            return {
                kind: "Identifier",
                name: "endl",
                ...this.rangeFrom(t, t),
            };
        }
        if (this.matchKeyword("nullptr")) {
            const t = this.previous();
            return {
                kind: "Identifier",
                name: "nullptr",
                ...this.rangeFrom(t, t),
            };
        }
        if (this.match("identifier")) {
            const id = this.previous();
            return {
                kind: "Identifier",
                name: id.text,
                ...this.rangeFrom(id, id),
            };
        }
        if (this.matchSymbol("(")) {
            const expr = this.parseExpression();
            this.consumeSymbol(")", "expected ')' after expression");
            return expr;
        }
        return null;
    }
    parseTemplateIdExpr() {
        const startIndex = this.index;
        if (this.tokens[startIndex] === undefined) {
            return null;
        }
        const token = this.peek();
        if (!this.looksLikeTemplateCallStart(startIndex) || token.kind === "eof") {
            return null;
        }
        this.advance();
        const templateName = token.text;
        if (!this.consumeSymbol("<", `expected '<' after ${templateName}`)) {
            return null;
        }
        const templateArgs = this.parseTemplateExprArguments(templateName);
        if (templateArgs === null) {
            return null;
        }
        if (!this.consumeTypeClose(`expected '>' after ${templateName}`)) {
            return null;
        }
        return {
            kind: "TemplateIdExpr",
            template: templateName,
            templateArgs,
            ...this.rangeToPrevious(token),
        };
    }
    parseTemplateExprArguments(templateName) {
        const args = [];
        if (getBuiltinTemplateComparatorSpec(templateName) !== null && this.checkSymbol(">")) {
            return args;
        }
        while (true) {
            if (this.checkTypeStart()) {
                const typeArg = this.parseType();
                if (typeArg === null) {
                    return null;
                }
                args.push({ kind: "TypeTemplateArg", type: typeArg });
            }
            else if (this.peek().kind === "number") {
                const numberToken = this.advance();
                if (/[.eE]/.test(numberToken.text)) {
                    this.errorAt(numberToken, `${templateName} template argument must be an integer or type`);
                    return null;
                }
                const value = Number(numberToken.text);
                if (!Number.isSafeInteger(value) || value < 0) {
                    this.errorAt(numberToken, "template integer argument must be a non-negative integer");
                    return null;
                }
                args.push({ kind: "IntTemplateArg", value });
            }
            else {
                this.errorAtCurrent(`expected template argument in ${templateName}`);
                return null;
            }
            this.splitShiftCloseToken();
            if (this.checkSymbol(">")) {
                break;
            }
            if (!this.consumeSymbol(",", `expected ',' in ${templateName} template argument list`)) {
                return null;
            }
        }
        return args;
    }
    looksLikeTemplateCallStart(startIndex) {
        const startToken = this.tokens[startIndex];
        const next = this.tokens[startIndex + 1];
        if (startToken === undefined ||
            !(startToken.kind === "identifier" || startToken.kind === "keyword") ||
            next?.kind !== "symbol" ||
            next.text !== "<") {
            return false;
        }
        if (getBuiltinTemplateComparatorSpec(startToken.text) !== null) {
            return true;
        }
        let depth = 0;
        let cursor = startIndex + 1;
        while (cursor < this.tokens.length) {
            const token = this.tokens[cursor];
            if (token === undefined) {
                return false;
            }
            if (token.kind === "symbol") {
                if (token.text === "<") {
                    depth += 1;
                }
                else if (token.text === ">>") {
                    depth -= 2;
                }
                else if (token.text === ">") {
                    depth -= 1;
                }
                if (depth <= 0) {
                    const after = this.tokens[cursor + 1];
                    return after?.kind === "symbol" && after.text === "(";
                }
            }
            cursor += 1;
        }
        return false;
    }
    parseLeftAssociative(parseOperand, operators) {
        let expr = parseOperand();
        while (this.matchAnySymbol(operators)) {
            const op = this.previous();
            const right = parseOperand();
            expr = {
                kind: "BinaryExpr",
                operator: op.text,
                left: expr,
                right,
                ...this.rangeFromNode(expr, right),
            };
        }
        return expr;
    }
    findStreamOperandEnd(symbol) {
        let depth = 0;
        let cursor = this.index;
        while (cursor < this.tokens.length) {
            const token = this.tokens[cursor];
            if (token === undefined || token.kind === "eof") {
                return cursor;
            }
            if (token.kind === "symbol") {
                if (token.text === "(" || token.text === "[") {
                    depth += 1;
                }
                else if (token.text === ")" || token.text === "]") {
                    depth = Math.max(0, depth - 1);
                }
                else if (depth === 0 &&
                    (token.text === symbol || token.text === ";" || token.text === ",")) {
                    return cursor;
                }
            }
            cursor += 1;
        }
        return cursor;
    }
}
class StreamOperandParser extends ExpressionParser {
    constructor(tokens, typeParams = []) {
        super(tokens);
        this.activeTypeParams = typeParams;
    }
    parseOperand() {
        const expr = this.parseExpression();
        if (this.errors.length > 0) {
            return null;
        }
        if (!this.isAtEnd()) {
            this.errorAtCurrent("unexpected token in expression");
            return null;
        }
        return expr;
    }
    getErrors() {
        return this.errors;
    }
}

function parse(tokens) {
    const parser = new Parser(tokens);
    return parser.parseProgram();
}
class Parser extends ExpressionParser {
    parseProgram() {
        const globals = [];
        const functions = [];
        while (!this.isAtEnd()) {
            if (this.matchKeyword("using")) {
                const next = this.peek();
                const afterNext = this.tokens[this.index + 1];
                if (next.kind === "identifier" && afterNext?.kind === "symbol" && afterNext.text === "=") {
                    // using T = type;
                    const aliasName = next.text;
                    this.advance(); // name
                    this.advance(); // =
                    const aliasedType = this.parseType();
                    if (aliasedType !== null) {
                        this.typeAliasMap.set(aliasName, aliasedType);
                    }
                    this.consumeSymbol(";", "expected ';' after using declaration");
                    continue;
                }
                // using namespace std;
                const namespaceOkay = this.consumeKeyword("namespace", "expected 'namespace' or type alias after 'using'");
                const namespaceName = namespaceOkay
                    ? this.consumeIdentifier("expected namespace name")
                    : null;
                const semicolonOkay = namespaceName !== null &&
                    namespaceName.text === "std" &&
                    this.consumeSymbol(";", "expected ';' after using directive");
                if (!namespaceOkay ||
                    namespaceName === null ||
                    namespaceName.text !== "std" ||
                    !semicolonOkay) {
                    if (namespaceName !== null && namespaceName.text !== "std") {
                        this.errorAt(namespaceName, "only 'using namespace std;' is supported");
                    }
                    this.synchronizeTopLevel();
                }
                continue;
            }
            if (this.checkKeyword("template")) {
                const templateDecl = this.parseTemplateFunction();
                if (templateDecl !== null) {
                    functions.push(templateDecl);
                }
                else {
                    this.synchronizeTopLevel();
                }
                continue;
            }
            if (!this.checkTypeStart()) {
                this.errorAtCurrent("expected type specifier");
                this.synchronizeTopLevel();
                continue;
            }
            const type = this.parseTypeSpecifier();
            if (type === null) {
                this.synchronizeTopLevel();
                continue;
            }
            let functionType = type;
            let cursor = this.index;
            while (this.tokens[cursor]?.kind === "symbol" && this.tokens[cursor]?.text === "*") {
                functionType = pointerType(functionType);
                cursor += 1;
            }
            if (this.tokens[cursor]?.kind === "symbol" && this.tokens[cursor]?.text === "&") {
                functionType = referenceType(functionType);
                cursor += 1;
            }
            const functionNameToken = this.tokens[cursor];
            if (functionNameToken?.kind !== "identifier") {
                this.errorAtCurrent("expected identifier");
                this.synchronizeTopLevel();
                continue;
            }
            const afterName = this.tokens[cursor + 1];
            if (afterName?.kind === "symbol" && afterName.text === "(") {
                this.index = cursor;
                this.advance();
                const nameToken = this.previous();
                this.advance();
                const params = this.parseParams();
                const body = this.parseRequiredBlock("expected block after function signature");
                if (body === null) {
                    this.synchronizeTopLevel();
                    continue;
                }
                functions.push({
                    kind: "FunctionDecl",
                    returnType: functionType,
                    name: nameToken.text,
                    params,
                    body,
                    ...this.rangeFromNode(nameToken, body),
                });
                continue;
            }
            const declarations = this.parseDeclarationList(type);
            if (declarations !== null) {
                globals.push(...declarations);
            }
            else {
                this.synchronizeTopLevel();
            }
        }
        if (!functions.some((f) => f.name === "main" && f.kind === "FunctionDecl")) {
            this.errors.push({ line: 1, col: 1, message: "'main' function is required" });
        }
        if (this.errors.length > 0) {
            return { ok: false, errors: this.errors };
        }
        const start = tokensStart(this.tokens);
        const program = {
            kind: "Program",
            globals,
            functions,
            line: start.line,
            col: start.col,
            endLine: this.previous().endLine,
            endCol: this.previous().endCol,
        };
        return { ok: true, program };
    }
    parseTemplateFunction() {
        const startToken = this.peek();
        this.advance(); // consume 'template'
        if (!this.consumeSymbol("<", "expected '<' after 'template'"))
            return null;
        const typeParams = [];
        while (!this.checkSymbol(">") && !this.isAtEnd()) {
            if (!this.consumeKeyword("typename", "expected 'typename' in template parameter list")) {
                return null;
            }
            const paramName = this.consumeIdentifier("expected type parameter name");
            if (paramName === null)
                return null;
            typeParams.push(paramName.text);
            if (!this.checkSymbol(">")) {
                if (!this.consumeSymbol(",", "expected ',' or '>' in template parameter list"))
                    return null;
            }
        }
        if (!this.consumeSymbol(">", "expected '>' after template parameter list"))
            return null;
        if (typeParams.length === 0) {
            this.errorAtCurrent("template parameter list must not be empty");
            return null;
        }
        this.activeTypeParams = typeParams;
        try {
            if (!this.checkTypeStart()) {
                this.errorAtCurrent("expected return type after template parameter list");
                return null;
            }
            const returnType = this.parseTypeSpecifier();
            if (returnType === null) {
                return null;
            }
            let functionType = returnType;
            let cursor = this.index;
            while (this.tokens[cursor]?.kind === "symbol" && this.tokens[cursor]?.text === "*") {
                functionType = pointerType(functionType);
                cursor += 1;
            }
            if (this.tokens[cursor]?.kind === "symbol" && this.tokens[cursor]?.text === "&") {
                functionType = referenceType(functionType);
                cursor += 1;
            }
            const nameToken = this.tokens[cursor];
            if (nameToken?.kind !== "identifier") {
                this.errorAtCurrent("expected function name");
                return null;
            }
            const afterName = this.tokens[cursor + 1];
            if (afterName?.kind !== "symbol" || afterName.text !== "(") {
                this.errorAtCurrent("expected '(' after function name");
                return null;
            }
            this.index = cursor;
            this.advance(); // name
            this.advance(); // (
            const params = this.parseParams();
            const body = this.parseRequiredBlock("expected block after function signature");
            if (body === null)
                return null;
            return {
                kind: "TemplateFunctionDecl",
                typeParams,
                returnType: functionType,
                name: nameToken.text,
                params,
                body,
                ...this.rangeFromNode(startToken, body),
            };
        }
        finally {
            this.activeTypeParams = [];
        }
    }
}

const KEYWORDS = new Set([
    "int",
    "long",
    "bool",
    "char",
    "string",
    "void",
    "double",
    "const",
    "signed",
    "auto",
    "vector",
    "using",
    "namespace",
    "template",
    "typename",
    "if",
    "else",
    "for",
    "while",
    "return",
    "break",
    "continue",
    "true",
    "false",
    "cin",
    "cout",
    "cerr",
    "endl",
    "nullptr",
]);
const TWO_CHAR_SYMBOLS = new Set([
    "==",
    "!=",
    "<=",
    ">=",
    "&&",
    "||",
    "++",
    "--",
    "+=",
    "-=",
    "*=",
    "/=",
    "%=",
    "<<",
    ">>",
]);
const ONE_CHAR_SYMBOLS = new Set([
    "(",
    ")",
    "{",
    "}",
    "[",
    "]",
    ";",
    ",",
    ":",
    ".",
    "+",
    "-",
    "*",
    "/",
    "%",
    "&",
    "^",
    "|",
    "<",
    ">",
    "=",
    "!",
    "?",
    "~",
]);
function lex(source) {
    const tokens = [];
    const errors = [];
    let index = 0;
    let line = 1;
    let col = 1;
    const peek = (offset = 0) => source[index + offset] ?? "";
    const advance = () => {
        const ch = source[index] ?? "";
        index += 1;
        if (ch === "\n") {
            line += 1;
            col = 1;
        }
        else {
            col += 1;
        }
        return ch;
    };
    const addToken = (kind, text, tokenLine, tokenCol, endLine, endCol) => {
        tokens.push({ kind, text, line: tokenLine, col: tokenCol, endLine, endCol });
    };
    while (index < source.length) {
        const ch = peek();
        if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
            advance();
            continue;
        }
        if (ch === "/" && peek(1) === "/") {
            while (index < source.length && peek() !== "\n") {
                advance();
            }
            continue;
        }
        if (ch === "/" && peek(1) === "*") {
            const startLine = line;
            const startCol = col;
            advance();
            advance();
            let closed = false;
            while (index < source.length) {
                if (peek() === "*" && peek(1) === "/") {
                    advance();
                    advance();
                    closed = true;
                    break;
                }
                advance();
            }
            if (!closed) {
                errors.push({
                    line: startLine,
                    col: startCol,
                    message: "unterminated block comment",
                });
            }
            continue;
        }
        if (/[A-Za-z_]/.test(ch)) {
            const tokenLine = line;
            const tokenCol = col;
            let text = "";
            while (/[A-Za-z0-9_]/.test(peek())) {
                text += advance();
            }
            addToken(KEYWORDS.has(text) ? "keyword" : "identifier", text, tokenLine, tokenCol, line, col);
            continue;
        }
        if (/[0-9]/.test(ch)) {
            const tokenLine = line;
            const tokenCol = col;
            let text = "";
            while (/[0-9]/.test(peek())) {
                text += advance();
            }
            if (peek() === "." && /[0-9]/.test(peek(1))) {
                text += advance();
                while (/[0-9]/.test(peek())) {
                    text += advance();
                }
            }
            if ((peek() === "e" || peek() === "E") && /[+\-0-9]/.test(peek(1))) {
                text += advance();
                if (peek() === "+" || peek() === "-") {
                    text += advance();
                }
                while (/[0-9]/.test(peek())) {
                    text += advance();
                }
            }
            addToken("number", text, tokenLine, tokenCol, line, col);
            continue;
        }
        if (ch === '"') {
            const tokenLine = line;
            const tokenCol = col;
            advance();
            let value = "";
            let closed = false;
            while (index < source.length) {
                const c = advance();
                if (c === '"') {
                    closed = true;
                    break;
                }
                if (c === "\\") {
                    const esc = advance();
                    if (esc === "n") {
                        value += "\n";
                    }
                    else if (esc === "t") {
                        value += "\t";
                    }
                    else if (esc === '"') {
                        value += '"';
                    }
                    else if (esc === "\\") {
                        value += "\\";
                    }
                    else {
                        value += esc;
                    }
                }
                else {
                    value += c;
                }
            }
            if (!closed) {
                errors.push({
                    line: tokenLine,
                    col: tokenCol,
                    message: "unterminated string literal",
                });
            }
            else {
                addToken("string", value, tokenLine, tokenCol, line, col);
            }
            continue;
        }
        if (ch === "'") {
            const tokenLine = line;
            const tokenCol = col;
            advance();
            let value = "";
            let closed = false;
            while (index < source.length) {
                const c = advance();
                if (c === "'") {
                    closed = true;
                    break;
                }
                if (c === "\\") {
                    const esc = advance();
                    if (esc === "n") {
                        value += "\n";
                    }
                    else if (esc === "t") {
                        value += "\t";
                    }
                    else if (esc === "'") {
                        value += "'";
                    }
                    else if (esc === '"') {
                        value += '"';
                    }
                    else if (esc === "\\") {
                        value += "\\";
                    }
                    else if (esc === "0") {
                        value += "\0";
                    }
                    else {
                        value += esc;
                    }
                }
                else {
                    value += c;
                }
            }
            if (!closed) {
                errors.push({
                    line: tokenLine,
                    col: tokenCol,
                    message: "unterminated character literal",
                });
            }
            else if (Array.from(value).length !== 1) {
                errors.push({
                    line: tokenLine,
                    col: tokenCol,
                    message: "character literal must contain exactly one character",
                });
            }
            else {
                addToken("char", value, tokenLine, tokenCol, line, col);
            }
            continue;
        }
        const two = `${ch}${peek(1)}`;
        if (TWO_CHAR_SYMBOLS.has(two)) {
            const tokenLine = line;
            const tokenCol = col;
            advance();
            advance();
            addToken("symbol", two, tokenLine, tokenCol, line, col);
            continue;
        }
        if (ONE_CHAR_SYMBOLS.has(ch)) {
            const tokenLine = line;
            const tokenCol = col;
            advance();
            addToken("symbol", ch, tokenLine, tokenCol, line, col);
            continue;
        }
        errors.push({ line, col, message: `unexpected character '${ch}'` });
        advance();
    }
    tokens.push({ kind: "eof", text: "<eof>", line, col, endLine: line, endCol: col });
    if (errors.length > 0) {
        return { ok: false, errors };
    }
    return { ok: true, tokens };
}

// ── Patterns ──────────────────────────────────────────────────────────────────
const RE_INCLUDE = /^\s*#\s*include\s*[<"]([^>"]+)[>"]\s*$/;
const RE_DEFINE = /^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)(\(([^)]*)\))?\s*(.*)/;
const RE_ANY_DIRECTIVE = /^\s*#/;
const RE_USING_NS_STD = /^\s*using\s+namespace\s+std\s*;\s*$/;
// ── Public API ────────────────────────────────────────────────────────────────
function preprocess(source) {
    const macros = new Map();
    const errors = [];
    const logical = joinContinuationLines(source.split("\n"));
    const output = [];
    for (const { text, line, span } of logical) {
        const blank = () => {
            for (let i = 0; i < span; i++)
                output.push("");
        };
        if (text.trimStart().startsWith("#")) {
            processDirective(text, line, macros, errors);
            blank();
            continue;
        }
        let expanded = expandLine(text, macros, line, errors);
        expanded = normalizeCompatibility(expanded);
        if (RE_USING_NS_STD.test(expanded)) {
            blank();
            continue;
        }
        output.push(expanded);
        for (let i = 1; i < span; i++)
            output.push("");
    }
    if (errors.length > 0)
        return { ok: false, errors };
    return { ok: true, source: output.join("\n") };
}
// ── Directive processing ──────────────────────────────────────────────────────
function processDirective(text, lineNo, macros, errors) {
    if (RE_INCLUDE.test(text))
        return;
    const defMatch = text.match(RE_DEFINE);
    if (defMatch !== null) {
        const name = defMatch[1] ?? "";
        const paramsGroup = defMatch[3];
        const body = (defMatch[4] ?? "").trim();
        if (paramsGroup === undefined) {
            macros.set(name, { kind: "object", name, body });
            return;
        }
        const rawParams = paramsGroup
            .split(",")
            .map((p) => p.trim())
            .filter((p) => p.length > 0);
        const variadic = rawParams.length > 0 && rawParams[rawParams.length - 1] === "...";
        const params = variadic ? rawParams.slice(0, -1) : rawParams;
        macros.set(name, { kind: "function", name, params, variadic, body });
        return;
    }
    if (RE_ANY_DIRECTIVE.test(text)) {
        errors.push({ line: lineNo, col: 1, message: "unsupported preprocessor directive" });
    }
}
// ── Macro expansion ───────────────────────────────────────────────────────────
const MAX_DEPTH = 32;
function expandLine(line, macros, lineNo, errors, depth = 0) {
    if (depth > MAX_DEPTH) {
        errors.push({ line: lineNo, col: 1, message: "macro expansion depth exceeded" });
        return line;
    }
    let result = "";
    let i = 0;
    while (i < line.length) {
        const ch = line[i] ?? "";
        if (ch === '"' || ch === "'") {
            const lit = readQuotedLiteral(line, i, ch);
            result += lit.text;
            i = lit.end;
            continue;
        }
        if (ch === "/" && line[i + 1] === "/") {
            result += line.slice(i);
            break;
        }
        if (ch === "/" && line[i + 1] === "*") {
            const end = line.indexOf("*/", i + 2);
            if (end === -1) {
                result += line.slice(i);
                break;
            }
            result += line.slice(i, end + 2);
            i = end + 2;
            continue;
        }
        if (isIdStart(ch)) {
            let j = i + 1;
            while (j < line.length && isIdPart(line[j] ?? ""))
                j++;
            const name = line.slice(i, j);
            const macro = macros.get(name);
            if (macro === undefined) {
                result += name;
                i = j;
                continue;
            }
            if (macro.kind === "object") {
                result += expandLine(macro.body, macros, lineNo, errors, depth + 1);
                i = j;
                continue;
            }
            const inv = readFunctionMacroInvocation(line, j);
            if (inv === null) {
                result += name;
                i = j;
                continue;
            }
            const expanded = applyFunctionMacro(macro, inv.args, macros, lineNo, errors, depth);
            if (expanded === null) {
                const minArgs = macro.params.length;
                const qualifier = macro.variadic ? `at least ${minArgs}` : `${minArgs}`;
                errors.push({
                    line: lineNo,
                    col: i + 1,
                    message: `macro '${macro.name}' expects ${qualifier} argument(s)`,
                });
                result += line.slice(i, inv.end);
                i = inv.end;
                continue;
            }
            result += expanded;
            i = inv.end;
            continue;
        }
        result += ch;
        i++;
    }
    return result;
}
function applyFunctionMacro(macro, rawArgs, macros, lineNo, errors, depth) {
    const minArgs = macro.params.length;
    if (macro.variadic ? rawArgs.length < minArgs : rawArgs.length !== minArgs) {
        return null;
    }
    let body = macro.body;
    for (let k = 0; k < macro.params.length; k++) {
        body = replaceIdentifier(body, macro.params[k] ?? "", rawArgs[k]?.trim() ?? "");
    }
    if (macro.variadic) {
        const varArgs = rawArgs
            .slice(minArgs)
            .map((a) => a.trim())
            .join(", ");
        body = replaceIdentifier(body, "__VA_ARGS__", varArgs);
    }
    return expandLine(body, macros, lineNo, errors, depth + 1);
}
// ── Compatibility normalization ───────────────────────────────────────────────
function normalizeCompatibility(line) {
    if (/^\s*((ios|ios_base)::sync_with_stdio|(cin|cout|cerr)\.tie)\s*\(/.test(line))
        return "";
    let s = line;
    s = s.replace(/\bios_base::/g, "");
    s = s.replace(/\bios::/g, "");
    s = s.replace(/\bsigned\s+main\s*\(/, "int main(");
    s = s.replace(/(\b[A-Za-z_][A-Za-z0-9_]*\b)\s*>>=(.*);/g, "$1 = $1 >> ($2);");
    s = s.replace(/(\b[A-Za-z_][A-Za-z0-9_]*\b)\s*<<=(.*);/g, "$1 = $1 << ($2);");
    s = s.replace(/\b(\d+)[eE]\+?(\d+)\b/g, (_m, base, exp) => {
        const e = Number(exp);
        return Number.isInteger(e) && e >= 0 && e <= 18 ? `${base}${"0".repeat(e)}` : _m;
    });
    s = s.replace(/\b(\d+)(ULL|ull|UL|ul|LU|lu|LL|ll|L|l|U|u)\b/g, "$1");
    return s;
}
// ── Lexer helpers ─────────────────────────────────────────────────────────────
function joinContinuationLines(rawLines) {
    const result = [];
    let i = 0;
    while (i < rawLines.length) {
        let text = rawLines[i] ?? "";
        const startLine = i + 1;
        let span = 1;
        while (text.endsWith("\\")) {
            text = text.slice(0, -1);
            i++;
            span++;
            if (i < rawLines.length) {
                text += (rawLines[i] ?? "").trimStart();
            }
        }
        result.push({ text, line: startLine, span });
        i++;
    }
    return result;
}
function readQuotedLiteral(line, start, quote) {
    let i = start + 1;
    while (i < line.length) {
        const ch = line[i] ?? "";
        if (ch === "\\") {
            i += 2;
            continue;
        }
        if (ch === quote) {
            i++;
            break;
        }
        i++;
    }
    return { text: line.slice(start, i), end: i };
}
function readFunctionMacroInvocation(line, start) {
    let i = start;
    while (i < line.length && /\s/.test(line[i] ?? ""))
        i++;
    if (line[i] !== "(")
        return null;
    i++;
    const args = [];
    let depth = 0;
    let current = "";
    while (i < line.length) {
        const ch = line[i] ?? "";
        if (ch === '"' || ch === "'") {
            const lit = readQuotedLiteral(line, i, ch);
            current += lit.text;
            i = lit.end;
            continue;
        }
        if (ch === "(") {
            depth++;
            current += ch;
            i++;
            continue;
        }
        if (ch === ")") {
            if (depth === 0) {
                if (current.trim().length > 0 || args.length > 0)
                    args.push(current);
                return { args, end: i + 1 };
            }
            depth--;
            current += ch;
            i++;
            continue;
        }
        if (ch === "," && depth === 0) {
            args.push(current);
            current = "";
            i++;
            continue;
        }
        current += ch;
        i++;
    }
    return null;
}
function replaceIdentifier(source, id, replacement) {
    let result = "";
    let i = 0;
    while (i < source.length) {
        const ch = source[i] ?? "";
        if (isIdStart(ch)) {
            let j = i + 1;
            while (j < source.length && isIdPart(source[j] ?? ""))
                j++;
            result += source.slice(i, j) === id ? replacement : source.slice(i, j);
            i = j;
            continue;
        }
        result += ch;
        i++;
    }
    return result;
}
function isIdStart(ch) {
    return /[A-Za-z_]/.test(ch);
}
function isIdPart(ch) {
    return /[A-Za-z0-9_]/.test(ch);
}

const freeCallHandlers = new Map();
const templateCallHandlers = new Map();
const methodRegistrations = [];
const memberRegistrations = [];
function registerFreeCall(name, handler) {
    freeCallHandlers.set(name, handler);
}
function registerTemplateCall(name, handler) {
    templateCallHandlers.set(name, handler);
}
function registerMethodHandler(registration) {
    methodRegistrations.push(registration);
}
function registerMemberHandler(registration) {
    memberRegistrations.push(registration);
}
function dispatchFreeCall(callee, args, line, col, ctx) {
    const handler = freeCallHandlers.get(callee);
    if (handler === undefined)
        return "not_registered";
    return handler(args, line, col, ctx);
}
function dispatchTemplateCall(expr, ctx) {
    const handler = templateCallHandlers.get(expr.callee.template);
    if (handler === undefined)
        return "not_registered";
    return handler(expr, ctx);
}
function dispatchMethodCall(receiverType, method, args, line, col, ctx) {
    for (const reg of methodRegistrations) {
        if (reg.matches(receiverType))
            return reg.handle(receiverType, method, args, line, col, ctx);
    }
    return "not_matched";
}
function dispatchMemberAccess(receiverType, member, line, col, ctx) {
    for (const reg of memberRegistrations) {
        if (reg.matches(receiverType))
            return reg.handle(receiverType, member, line, col, ctx);
    }
    return "not_matched";
}

function checkMakePair(args, line, col, ctx) {
    const spec = getBuiltinTemplateFactorySpec("make_pair");
    if (spec === null) {
        ctx.pushError(line, col, "make_pair: internal error");
        return null;
    }
    if (args.length !== spec.maxArgs) {
        ctx.pushError(line, col, `make_pair requires ${describeBuiltinArity(spec)} arguments`);
    }
    const firstType = ctx.validateExpr(args[0] ?? null);
    const secondType = ctx.validateExpr(args[1] ?? null);
    if (firstType === null || secondType === null)
        return null;
    return pairType(firstType, secondType);
}
function checkMakeTuple(args, line, col, ctx) {
    const spec = getBuiltinTemplateFactorySpec("make_tuple");
    if (spec === null) {
        ctx.pushError(line, col, "make_tuple: internal error");
        return null;
    }
    if (args.length < spec.minArgs) {
        ctx.pushError(line, col, `make_tuple requires ${describeBuiltinArity(spec)} arguments`);
        return null;
    }
    const elementTypes = [];
    for (const arg of args) {
        const elementType = ctx.validateExpr(arg);
        if (elementType === null)
            return null;
        elementTypes.push(elementType);
    }
    return tupleType(elementTypes);
}
registerFreeCall("make_pair", checkMakePair);
registerFreeCall("make_tuple", checkMakeTuple);

function checkTupleGet(expr, ctx) {
    const index = getSingleIntTemplateArg(expr.callee);
    if (index === null) {
        ctx.pushError(expr.line, expr.col, "get requires a single non-negative integer template argument");
        return null;
    }
    if (expr.args.length !== 1) {
        ctx.pushError(expr.line, expr.col, "get requires exactly 1 argument");
    }
    const tupleExpr = expr.args[0];
    const tupleTypeNode = tupleExpr === undefined ? null : ctx.inferExprType(tupleExpr);
    if (tupleTypeNode === null)
        return null;
    if (!isTupleType(tupleTypeNode)) {
        ctx.pushError(expr.line, expr.col, "type mismatch: expected tuple");
        return null;
    }
    const elementTypes = tupleElementTypes(tupleTypeNode);
    const elementType = elementTypes[index];
    if (elementType === undefined) {
        ctx.pushError(expr.line, expr.col, `tuple index ${index.toString()} out of range for tuple of size ${elementTypes.length}`);
        return null;
    }
    return elementType;
}
registerTemplateCall("get", checkTupleGet);

function checkPairMember(receiverType, member, line, col, ctx) {
    if (!isPairType(receiverType))
        return null;
    const spec = getPairMemberSpec(member);
    if (spec === null) {
        ctx.pushError(line, col, `unknown pair member '${member}'`);
        return null;
    }
    return spec.name === "first" ? pairFirstType(receiverType) : pairSecondType(receiverType);
}
function checkMapMethod(receiverType, method, args, line, col, ctx) {
    if (!isMapType(receiverType))
        return null;
    const mapSpec = getMapMethodSpec(method);
    if (mapSpec === null) {
        ctx.pushError(line, col, `unknown map method '${method}'`);
        for (const arg of args)
            ctx.validateExpr(arg);
        return null;
    }
    if (args.length < mapSpec.minArgs || args.length > mapSpec.maxArgs) {
        ctx.pushError(line, col, `${method} requires no arguments`);
    }
    return { kind: "PrimitiveType", name: mapSpec.returns };
}
registerMemberHandler({
    matches: isPairType,
    handle: (receiverType, member, line, col, ctx) => checkPairMember(receiverType, member, line, col, ctx),
});
registerMethodHandler({
    matches: isMapType,
    handle: (receiverType, method, args, line, col, ctx) => checkMapMethod(receiverType, method, args, line, col, ctx),
});

function checkSort(args, line, col, ctx) {
    const spec = getBuiltinRangeAlgorithmSpec("sort");
    if (spec === null) {
        ctx.pushError(line, col, "sort: internal error");
        return { kind: "PrimitiveType", name: "void" };
    }
    if (args.length < spec.minArgs || args.length > spec.maxArgs) {
        ctx.pushError(line, col, `sort requires ${describeBuiltinArity(spec)} arguments`);
    }
    validateVectorRangeArgs(args[0], args[1], "sort", line, col, ctx);
    if (args[2] !== undefined) {
        const comparator = args[2];
        if (!isValidBuiltinTemplateComparatorCall(comparator)) {
            ctx.pushError(comparator.line, comparator.col, "unsupported sort comparator");
        }
    }
    return { kind: "PrimitiveType", name: "void" };
}
function checkReverse(args, line, col, ctx) {
    const spec = getBuiltinRangeAlgorithmSpec("reverse");
    if (spec === null) {
        ctx.pushError(line, col, "reverse: internal error");
        return { kind: "PrimitiveType", name: "void" };
    }
    if (args.length < spec.minArgs || args.length > spec.maxArgs) {
        ctx.pushError(line, col, `reverse requires ${describeBuiltinArity(spec)} arguments`);
    }
    validateVectorRangeArgs(args[0], args[1], "reverse", line, col, ctx);
    return { kind: "PrimitiveType", name: "void" };
}
function checkFill(args, line, col, ctx) {
    const spec = getBuiltinRangeAlgorithmSpec("fill");
    if (spec === null) {
        ctx.pushError(line, col, "fill: internal error");
        return { kind: "PrimitiveType", name: "void" };
    }
    if (args.length < spec.minArgs || args.length > spec.maxArgs) {
        ctx.pushError(line, col, `fill requires ${describeBuiltinArity(spec)} arguments`);
    }
    const rangeType = validateVectorRangeArgs(args[0], args[1], "fill", line, col, ctx);
    ctx.validateExpr(args[2] ?? null, rangeType === null ? undefined : vectorElementType(rangeType));
    return { kind: "PrimitiveType", name: "void" };
}
function validateVectorRangeArgs(beginExpr, endExpr, callee, line, col, ctx) {
    const beginType = beginExpr === undefined ? null : ctx.inferExprType(beginExpr);
    const endType = endExpr === undefined ? null : ctx.inferExprType(endExpr);
    if (beginType === null || endType === null) {
        if (beginExpr === undefined || endExpr === undefined) {
            ctx.pushError(line, col, `${callee} requires exactly 2 iterator arguments`);
        }
        return null;
    }
    if (!isIteratorType(beginType) || !isIteratorType(endType)) {
        ctx.pushError(line, col, `${callee} requires vector iterators`);
        return null;
    }
    const beginContainerType = iteratorContainerType(beginType);
    const endContainerType = iteratorContainerType(endType);
    if (!ctx.isAssignable(beginContainerType, endContainerType) ||
        !ctx.isAssignable(endContainerType, beginContainerType)) {
        ctx.pushError(line, col, `${callee} requires iterators from the same vector`);
        return null;
    }
    if (!isVectorType(beginContainerType)) {
        ctx.pushError(line, col, `${callee} requires a vector range`);
        return null;
    }
    if (isDistinctVectorRange(beginExpr, endExpr)) {
        ctx.pushError(line, col, `${callee} requires iterators from the same vector`);
        return null;
    }
    if (!isFullVectorRange(beginExpr, endExpr)) {
        ctx.pushError(line, col, `${callee} currently requires the full vector range`);
        return null;
    }
    return beginContainerType;
}
function isDistinctVectorRange(beginExpr, endExpr) {
    return (beginExpr.kind === "MethodCallExpr" &&
        beginExpr.method === "begin" &&
        beginExpr.args.length === 0 &&
        endExpr.kind === "MethodCallExpr" &&
        endExpr.method === "end" &&
        endExpr.args.length === 0 &&
        !sameExpr(beginExpr.receiver, endExpr.receiver));
}
function isFullVectorRange(beginExpr, endExpr) {
    return (beginExpr.kind === "MethodCallExpr" &&
        beginExpr.method === "begin" &&
        beginExpr.args.length === 0 &&
        endExpr.kind === "MethodCallExpr" &&
        endExpr.method === "end" &&
        endExpr.args.length === 0 &&
        sameExpr(beginExpr.receiver, endExpr.receiver));
}
function sameExpr(left, right) {
    if (left.kind !== right.kind)
        return false;
    switch (left.kind) {
        case "Identifier":
            return right.kind === "Identifier" && left.name === right.name;
        case "Literal":
            return (right.kind === "Literal" && left.valueType === right.valueType && left.value === right.value);
        case "TemplateIdExpr":
            return (right.kind === "TemplateIdExpr" &&
                left.template === right.template &&
                JSON.stringify(left.templateArgs) === JSON.stringify(right.templateArgs));
        case "CallExpr":
            return (right.kind === "CallExpr" &&
                left.callee === right.callee &&
                sameExprList(left.args, right.args));
        case "TemplateCallExpr":
            return (right.kind === "TemplateCallExpr" &&
                sameExpr(left.callee, right.callee) &&
                sameExprList(left.args, right.args));
        case "MemberAccessExpr":
            return (right.kind === "MemberAccessExpr" &&
                left.member === right.member &&
                sameExpr(left.receiver, right.receiver));
        case "MethodCallExpr":
            return (right.kind === "MethodCallExpr" &&
                left.method === right.method &&
                sameExpr(left.receiver, right.receiver) &&
                sameExprList(left.args, right.args));
        case "IndexExpr":
            return (right.kind === "IndexExpr" &&
                sameExpr(left.target, right.target) &&
                sameExpr(left.index, right.index));
        case "UnaryExpr":
            return (right.kind === "UnaryExpr" &&
                left.operator === right.operator &&
                left.isPostfix === right.isPostfix &&
                sameExpr(left.operand, right.operand));
        case "AddressOfExpr":
            return right.kind === "AddressOfExpr" && sameExpr(left.target, right.target);
        case "DerefExpr":
            return right.kind === "DerefExpr" && sameExpr(left.pointer, right.pointer);
        case "BinaryExpr":
            return (right.kind === "BinaryExpr" &&
                left.operator === right.operator &&
                sameExpr(left.left, right.left) &&
                sameExpr(left.right, right.right));
        case "ConditionalExpr":
            return (right.kind === "ConditionalExpr" &&
                sameExpr(left.condition, right.condition) &&
                sameExpr(left.thenExpr, right.thenExpr) &&
                sameExpr(left.elseExpr, right.elseExpr));
        case "AssignExpr":
            return (right.kind === "AssignExpr" &&
                left.operator === right.operator &&
                sameExpr(left.target, right.target) &&
                sameExpr(left.value, right.value));
        case "CastExpr":
            return (right.kind === "CastExpr" &&
                left.castType.name === right.castType.name &&
                sameExpr(left.operand, right.operand));
        case "InitListExpr":
            return right.kind === "InitListExpr" && sameExprList(left.elements, right.elements);
    }
}
function sameExprList(left, right) {
    return (left.length === right.length &&
        left.every((expr, index) => sameExpr(expr, right[index])));
}
registerFreeCall("sort", checkSort);
registerFreeCall("reverse", checkReverse);
registerFreeCall("fill", checkFill);

function checkAbs(args, line, col, ctx) {
    const spec = getBuiltinValueFunctionSpec("abs");
    if (spec === null) {
        ctx.pushError(line, col, "abs: internal error");
        return { kind: "PrimitiveType", name: "int" };
    }
    if (args.length !== spec.maxArgs) {
        ctx.pushError(line, col, `abs requires ${describeBuiltinArity(spec)} argument`);
    }
    ctx.validateExpr(args[0] ?? null, "int");
    return { kind: "PrimitiveType", name: "int" };
}
function checkMax(args, line, col, ctx) {
    const spec = getBuiltinValueFunctionSpec("max");
    if (spec === null) {
        ctx.pushError(line, col, "max: internal error");
        return { kind: "PrimitiveType", name: "int" };
    }
    if (args.length !== spec.maxArgs) {
        ctx.pushError(line, col, `max requires ${describeBuiltinArity(spec)} arguments`);
    }
    ctx.validateExpr(args[0] ?? null, "int");
    ctx.validateExpr(args[1] ?? null, "int");
    return { kind: "PrimitiveType", name: "int" };
}
function checkMin(args, line, col, ctx) {
    const spec = getBuiltinValueFunctionSpec("min");
    if (spec === null) {
        ctx.pushError(line, col, "min: internal error");
        return { kind: "PrimitiveType", name: "int" };
    }
    if (args.length !== spec.maxArgs) {
        ctx.pushError(line, col, `min requires ${describeBuiltinArity(spec)} arguments`);
    }
    ctx.validateExpr(args[0] ?? null, "int");
    ctx.validateExpr(args[1] ?? null, "int");
    return { kind: "PrimitiveType", name: "int" };
}
function checkSwap(args, line, col, ctx) {
    const spec = getBuiltinValueFunctionSpec("swap");
    if (spec === null) {
        ctx.pushError(line, col, "swap: internal error");
        return { kind: "PrimitiveType", name: "void" };
    }
    if (args.length !== spec.maxArgs) {
        ctx.pushError(line, col, `swap requires ${describeBuiltinArity(spec)} arguments`);
    }
    const left = args[0];
    const right = args[1];
    if (left !== undefined) {
        const leftType = ctx.validateExpr(left);
        if (!ctx.isAssignableExpr(left)) {
            ctx.pushError(left.line, left.col, "swap arguments must be lvalues");
        }
        if (right !== undefined) {
            const rightType = ctx.validateExpr(right, leftType ?? undefined);
            if (!ctx.isAssignableExpr(right)) {
                ctx.pushError(right.line, right.col, "swap arguments must be lvalues");
            }
            if (leftType !== null && rightType !== null && !ctx.isAssignable(rightType, leftType)) {
                ctx.pushError(line, col, `cannot convert '${typeToString(rightType)}' to '${typeToString(leftType)}'`);
            }
        }
    }
    else if (right !== undefined) {
        ctx.validateExpr(right);
    }
    return { kind: "PrimitiveType", name: "void" };
}
function checkSetprecision(args, line, col, ctx) {
    if (args.length !== 1) {
        ctx.pushError(line, col, "setprecision requires 1 argument");
    }
    ctx.validateExpr(args[0] ?? null, "int");
    return { kind: "PrimitiveType", name: "void" };
}
registerFreeCall("abs", checkAbs);
registerFreeCall("max", checkMax);
registerFreeCall("min", checkMin);
registerFreeCall("setprecision", checkSetprecision);
registerFreeCall("swap", checkSwap);

function checkVectorConstructor(expr, ctx) {
    const elementType = getSingleTypeTemplateArg(expr.callee);
    if (elementType === null) {
        ctx.pushError(expr.line, expr.col, "vector constructor requires exactly 1 type argument");
        return null;
    }
    const vType = vectorType(elementType);
    if (expr.args.length >= 1) {
        ctx.validateExpr(expr.args[0] ?? null, "int");
    }
    if (expr.args.length >= 2) {
        ctx.validateExpr(expr.args[1] ?? null, vectorElementType(vType));
    }
    if (expr.args.length > 2) {
        ctx.pushError(expr.line, expr.col, "too many arguments for vector constructor");
    }
    return vType;
}
function checkVectorMethod(receiverType, method, args, line, col, ctx) {
    if (!isVectorType(receiverType))
        return null;
    const vecSpec = getVectorMethodSpec(method);
    if (vecSpec === null) {
        ctx.pushError(line, col, `unknown vector method '${method}'`);
        for (const arg of args)
            ctx.validateExpr(arg);
        return null;
    }
    if (args.length < vecSpec.minArgs || args.length > vecSpec.maxArgs) {
        ctx.pushError(line, col, `${method} requires ${describeVectorMethodArgs(vecSpec)}`);
    }
    if (method === "push_back") {
        ctx.validateExpr(args[0] ?? null, vectorElementType(receiverType));
    }
    else if (method === "resize") {
        ctx.validateExpr(args[0] ?? null, "int");
        if (args.length >= 2) {
            ctx.validateExpr(args[1] ?? null, vectorElementType(receiverType));
        }
    }
    switch (vecSpec.returns) {
        case "void":
            return { kind: "PrimitiveType", name: "void" };
        case "int":
            return { kind: "PrimitiveType", name: "int" };
        case "bool":
            return { kind: "PrimitiveType", name: "bool" };
        case "element":
            return vectorElementType(receiverType);
        case "iterator":
            return iteratorType(receiverType);
    }
}
registerTemplateCall("vector", checkVectorConstructor);
registerMethodHandler({
    matches: isVectorType,
    handle: (receiverType, method, args, line, col, ctx) => checkVectorMethod(receiverType, method, args, line, col, ctx),
});

function makeCheckCtx(context, validateExpr, inferExprType) {
    return {
        pushError: (line, col, message) => context.errors.push({ line, col, message }),
        validateExpr: (expr, expected) => validateExpr(expr, context, expected),
        inferExprType: (expr) => inferExprType(expr, context),
        isAssignableExpr,
        isAssignable,
    };
}
function validateBuiltinCall(callee, args, line, col, context, validateExpr, inferExprType) {
    const ctx = makeCheckCtx(context, validateExpr, inferExprType);
    const result = dispatchFreeCall(callee, args, line, col, ctx);
    return result === "not_registered" ? undefined : result;
}
function validateTemplateCall(expr, context, validateExpr, inferExprType, validateArgumentAgainstParam, validateInstantiatedFn) {
    const ctx = makeCheckCtx(context, validateExpr, inferExprType);
    if (getBuiltinTemplateComparatorSpec(expr.callee.template) !== null)
        return null;
    const templateFn = context.templateFunctions.get(expr.callee.template);
    if (templateFn !== undefined) {
        return validateExplicitTemplateFunctionCall(templateFn, expr, context, validateExpr, validateArgumentAgainstParam, validateInstantiatedFn);
    }
    const result = dispatchTemplateCall(expr, ctx);
    if (result !== "not_registered")
        return result;
    context.errors.push({
        line: expr.line,
        col: expr.col,
        message: `unsupported template call '${expr.callee.template}'`,
    });
    for (const arg of expr.args)
        validateExpr(arg, context);
    return null;
}
function validateMethodCall(receiver, method, args, line, col, context, validateExpr, inferExprType) {
    const receiverType = inferExprType(receiver, context);
    if (receiverType === null) {
        for (const arg of args)
            validateExpr(arg, context);
        return null;
    }
    const ctx = makeCheckCtx(context, validateExpr, inferExprType);
    const result = dispatchMethodCall(receiverType, method, args, line, col, ctx);
    if (result === "not_matched") {
        context.errors.push({ line, col, message: "type mismatch: expected array/vector/pair/map" });
        for (const arg of args)
            validateExpr(arg, context);
        return null;
    }
    return result;
}
function validateExplicitTemplateFunctionCall(templateFn, expr, context, validateExpr, validateArgumentAgainstParam, validateInstantiatedFn) {
    if (expr.callee.templateArgs.length !== templateFn.typeParams.length) {
        context.errors.push({
            line: expr.line,
            col: expr.col,
            message: `'${templateFn.name}' requires ${templateFn.typeParams.length.toString()} template argument${templateFn.typeParams.length === 1 ? "" : "s"}`,
        });
        for (const arg of expr.args)
            validateExpr(arg, context);
        return null;
    }
    const map = new Map();
    for (let i = 0; i < templateFn.typeParams.length; i += 1) {
        const typeParam = templateFn.typeParams[i];
        const templateArg = expr.callee.templateArgs[i];
        if (typeParam === undefined || templateArg === undefined || !isTypeTemplateArg(templateArg)) {
            context.errors.push({
                line: expr.line,
                col: expr.col,
                message: `explicit template arguments for '${templateFn.name}' must be types`,
            });
            for (const arg of expr.args)
                validateExpr(arg, context);
            return null;
        }
        map.set(typeParam, templateArg.type);
    }
    const key = instantiationKey(templateFn.name, map, templateFn.typeParams);
    if (context.instantiatingTemplates.has(key))
        return null;
    context.instantiatingTemplates.add(key);
    const instantiated = instantiateFunction(templateFn, map);
    for (let i = 0; i < expr.args.length; i += 1) {
        const arg = expr.args[i];
        const param = instantiated.params[i];
        if (arg !== undefined && param !== undefined) {
            validateArgumentAgainstParam(arg, param.type, context);
        }
    }
    validateInstantiatedFn(instantiated, context);
    context.instantiatingTemplates.delete(key);
    return instantiated.returnType;
}
function validateMemberAccess(receiver, member, line, col, context, validateExpr, inferExprType) {
    const receiverType = inferExprType(receiver, context);
    if (receiverType === null) {
        return null;
    }
    const ctx = makeCheckCtx(context, validateExpr, inferExprType);
    const result = dispatchMemberAccess(receiverType, member, line, col, ctx);
    if (result === "not_matched") {
        context.errors.push({ line, col, message: "type mismatch: expected pair" });
        return null;
    }
    return result;
}
function validateTemplateFunctionCall(templateFn, args, line, col, context, validateExpr, inferExprType, validateArgumentAgainstParam, validateInstantiatedFn) {
    if (args.length !== templateFn.params.length) {
        context.errors.push({
            line,
            col,
            message: `'${templateFn.name}' requires ${templateFn.params.length.toString()} argument${templateFn.params.length === 1 ? "" : "s"}`,
        });
        for (const arg of args)
            validateExpr(arg, context);
        return null;
    }
    const argTypes = args.map((arg) => inferExprType(arg, context));
    const map = inferTypeArgs(templateFn.typeParams, templateFn.params, argTypes);
    if (map === null) {
        context.errors.push({
            line,
            col,
            message: `cannot deduce template arguments for '${templateFn.name}'`,
        });
        for (const arg of args)
            validateExpr(arg, context);
        return null;
    }
    const key = instantiationKey(templateFn.name, map, templateFn.typeParams);
    if (context.instantiatingTemplates.has(key))
        return null;
    context.instantiatingTemplates.add(key);
    const instantiated = instantiateFunction(templateFn, map);
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i];
        const param = instantiated.params[i];
        if (arg !== undefined && param !== undefined) {
            validateArgumentAgainstParam(arg, param.type, context);
        }
    }
    validateInstantiatedFn(instantiated, context);
    context.instantiatingTemplates.delete(key);
    return instantiated.returnType;
}

function validateProgram(program) {
    const { functions, templateFunctions, errors } = collectFunctions(program);
    const context = {
        errors,
        functions,
        templateFunctions,
        scopes: [new Map()],
        loopDepth: 0,
        currentReturnType: null,
        instantiatingTemplates: new Set(),
    };
    validateMainSignature(functions, context);
    for (const decl of program.globals) {
        validateDecl(decl, context);
    }
    for (const fn of program.functions) {
        if (fn.kind === "FunctionDecl") {
            validateFunction(fn, context);
        }
    }
    return context.errors;
}
function collectFunctions(program) {
    const functions = new Map();
    const templateFunctions = new Map();
    const errors = [];
    for (const fn of program.functions) {
        if (functions.has(fn.name) || templateFunctions.has(fn.name)) {
            errors.push({ line: fn.line, col: fn.col, message: `redefinition of function '${fn.name}'` });
            continue;
        }
        if (fn.kind === "TemplateFunctionDecl") {
            templateFunctions.set(fn.name, fn);
        }
        else {
            functions.set(fn.name, fn);
        }
    }
    return { functions, templateFunctions, errors };
}
function validateMainSignature(functions, context) {
    const main = functions.get("main");
    if (main === undefined) {
        return;
    }
    if (!isPrimitiveType(main.returnType) || main.returnType.name !== "int") {
        pushError(context, main.line, main.col, "'main' must return 'int'");
    }
    if (main.params.length !== 0) {
        pushError(context, main.line, main.col, "'main' must not take any arguments");
    }
}
function validateFunction(fn, context) {
    validateFunctionReturnType(fn, context);
    pushScope(context);
    const previousReturnType = context.currentReturnType;
    context.currentReturnType = fn.returnType;
    for (const param of fn.params) {
        validateParameterType(param.type, param.line, param.col, context);
        defineSymbol(param.name, param.type, param.line, param.col, context);
    }
    validateBlock(fn.body.statements, context);
    context.currentReturnType = previousReturnType;
    popScope(context);
}
function validateParameterType(type, line, col, context) {
    validateTypeNode(type, line, col, context);
    if (containsVoid(type)) {
        pushError(context, line, col, "parameter type cannot be void");
        return;
    }
    if (containsReferenceBelowTopLevel(type)) {
        pushError(context, line, col, "array/vector element type cannot be reference");
    }
}
function validateFunctionReturnType(fn, context) {
    validateTypeNode(fn.returnType, fn.line, fn.col, context);
    if (fn.returnType.kind === "ArrayType" || fn.returnType.kind === "ReferenceType") {
        pushError(context, fn.line, fn.col, `function return type cannot be ${fn.returnType.kind === "ArrayType" ? "array" : "reference"}`);
    }
}
function validateBlock(statements, context) {
    pushScope(context);
    for (const stmt of statements) {
        validateStatement(stmt, context);
    }
    popScope(context);
}
function validateStatement(stmt, context) {
    switch (stmt.kind) {
        case "BlockStmt":
            validateBlock(stmt.statements, context);
            return;
        case "DeclGroupStmt":
            for (const decl of stmt.declarations) {
                validateDecl(decl, context);
            }
            return;
        case "VarDecl":
        case "ArrayDecl":
            validateDecl(stmt, context);
            return;
        case "RangeForStmt":
            validateRangeFor(stmt, context);
            return;
        case "IfStmt":
            for (const branch of stmt.branches) {
                validateConditionExpr(branch.condition, context);
                validateBlock(branch.thenBlock.statements, context);
            }
            if (stmt.elseBlock !== null) {
                validateBlock(stmt.elseBlock.statements, context);
            }
            return;
        case "WhileStmt":
            validateConditionExpr(stmt.condition, context);
            validateLoopBody(stmt.body.statements, context);
            return;
        case "ForStmt":
            pushScope(context);
            if (stmt.init.kind === "varDecl") {
                validateDecl(stmt.init.value, context);
            }
            else if (stmt.init.kind === "declGroup") {
                for (const decl of stmt.init.value) {
                    validateDecl(decl, context);
                }
            }
            else if (stmt.init.kind === "expr") {
                validateExpr(stmt.init.value, context);
            }
            if (stmt.condition !== null) {
                validateConditionExpr(stmt.condition, context);
            }
            if (stmt.update !== null) {
                validateExpr(stmt.update, context);
            }
            validateLoopBody(stmt.body.statements, context);
            popScope(context);
            return;
        case "ReturnStmt":
            validateReturn(stmt, context);
            return;
        case "BreakStmt":
            if (context.loopDepth === 0) {
                pushError(context, stmt.line, stmt.col, "break statement not within a loop");
            }
            return;
        case "ContinueStmt":
            if (context.loopDepth === 0) {
                pushError(context, stmt.line, stmt.col, "continue statement not within a loop");
            }
            return;
        case "ExprStmt":
            validateExpr(stmt.expression, context);
            return;
        case "CoutStmt":
        case "CerrStmt":
            for (const value of stmt.values) {
                validateExpr(value, context);
            }
            return;
        case "CinStmt":
            for (const target of stmt.targets) {
                const type = validateExpr(target, context);
                if (type === null || !isInputTargetType(type)) {
                    pushError(context, target.line, target.col, "invalid cin target");
                }
            }
            for (const expr of stmt.trailingExprs) {
                validateExpr(expr, context);
            }
            return;
    }
}
function validateDecl(stmt, context) {
    switch (stmt.kind) {
        case "VarDecl":
            validateTypeNode(stmt.type, stmt.line, stmt.col, context);
            if (isArrayType(stmt.type)) {
                pushError(context, stmt.line, stmt.col, `variable type cannot be '${typeToString(stmt.type)}'`);
            }
            else if (containsVoid(stmt.type)) {
                pushError(context, stmt.line, stmt.col, "variable type cannot be void");
            }
            if (containsReferenceBelowTopLevel(stmt.type)) {
                pushError(context, stmt.line, stmt.col, "array/vector element type cannot be reference");
            }
            if (isReferenceType(stmt.type)) {
                if (stmt.initializer === null) {
                    pushError(context, stmt.line, stmt.col, "reference variable must be initialized");
                }
                else {
                    validateReferenceBinding(stmt.initializer, stmt.type.referredType, context);
                }
            }
            else if (stmt.initializer !== null) {
                if (stmt.initializer.kind === "InitListExpr") {
                    if (!isVectorType(stmt.type)) {
                        pushError(context, stmt.line, stmt.col, "initializer list requires vector type");
                    }
                    else {
                        const elemType = vectorElementType(stmt.type);
                        for (const elem of stmt.initializer.elements) {
                            validateExpr(elem, context, elemType);
                        }
                    }
                }
                else {
                    validateExpr(stmt.initializer, context, stmt.type);
                }
            }
            defineSymbol(stmt.name, stmt.type, stmt.line, stmt.col, context);
            return;
        case "ArrayDecl":
            validateTypeNode(stmt.type, stmt.line, stmt.col, context);
            if (containsVoid(stmt.type)) {
                pushError(context, stmt.line, stmt.col, "array element type cannot be void");
            }
            if (containsReferenceBelowTopLevel(stmt.type.elementType)) {
                pushError(context, stmt.line, stmt.col, "array element type cannot be reference");
            }
            for (const init of stmt.initializers) {
                validateExpr(init, context, baseElementType(stmt.type));
            }
            defineSymbol(stmt.name, stmt.type, stmt.line, stmt.col, context);
            return;
    }
}
function validateRangeFor(stmt, context) {
    const sourceType = validateExpr(stmt.source, context);
    const elementType = sourceType === null
        ? null
        : getIterableElementType(sourceType, stmt.source.line, stmt.source.col, context);
    const itemType = stmt.itemType ?? elementType;
    if (itemType === null) {
        pushScope(context);
        validateBlock(stmt.body.statements, context);
        popScope(context);
        return;
    }
    if (!isAssignable(elementType ?? itemType, itemType)) {
        pushError(context, stmt.line, stmt.col, `cannot convert '${typeToString(elementType ?? itemType)}' to '${typeToString(itemType)}'`);
    }
    pushScope(context);
    defineSymbol(stmt.itemName, stmt.itemByReference ? { kind: "ReferenceType", referredType: itemType } : itemType, stmt.line, stmt.col, context);
    validateBlock(stmt.body.statements, context);
    popScope(context);
}
function validateReturn(stmt, context) {
    const returnType = context.currentReturnType;
    if (returnType === null) {
        return;
    }
    if (isPrimitiveType(returnType) && returnType.name === "void") {
        if (stmt.value !== null) {
            pushError(context, stmt.line, stmt.col, "return-statement with a value, in function returning 'void'");
        }
        return;
    }
    if (stmt.value === null) {
        pushError(context, stmt.line, stmt.col, "return-statement with no value, in function returning non-void");
        return;
    }
    validateExpr(stmt.value, context, returnType);
}
function validateExpr(expr, context, expected) {
    if (expr === null) {
        return null;
    }
    const type = inferExprType(expr, context);
    if (type !== null && expected !== undefined) {
        const expectedType = normalizeExpectedType(expected);
        if (expectedType.kind === "PointerType" && isNullPointerConstantExpr(expr)) {
            return type;
        }
        if (!isAssignable(type, expectedType)) {
            pushError(context, expr.line, expr.col, `cannot convert '${typeToString(type)}' to '${typeToString(expectedType)}'`);
        }
    }
    return type;
}
function validateConditionExpr(expr, context) {
    const type = validateExpr(expr, context);
    if (type !== null && !isBoolType(type) && !isNumericType(type)) {
        pushError(context, expr.line, expr.col, `cannot convert '${typeToString(type)}' to 'bool'`);
    }
}
function inferExprType(expr, context) {
    switch (expr.kind) {
        case "Literal":
            if (expr.valueType === "int")
                return { kind: "PrimitiveType", name: "int" };
            if (expr.valueType === "double")
                return { kind: "PrimitiveType", name: "double" };
            if (expr.valueType === "bool")
                return { kind: "PrimitiveType", name: "bool" };
            if (expr.valueType === "char")
                return { kind: "PrimitiveType", name: "char" };
            return { kind: "PrimitiveType", name: "string" };
        case "Identifier":
            if (expr.name === "endl")
                return { kind: "PrimitiveType", name: "string" };
            if (expr.name === "fixed")
                return { kind: "PrimitiveType", name: "void" };
            if (expr.name === "nullptr")
                return { kind: "PrimitiveType", name: "int" };
            return unwrapReference(resolveSymbol(expr.name, expr.line, expr.col, context));
        case "IndexExpr": {
            const targetType = inferExprType(expr.target, context);
            if (targetType === null)
                return null;
            if (isStringType(targetType)) {
                validateExpr(expr.index, context, "int");
                return { kind: "PrimitiveType", name: "char" };
            }
            if (isArrayType(targetType) || isVectorType(targetType)) {
                validateExpr(expr.index, context, "int");
                return isArrayType(targetType) ? targetType.elementType : vectorElementType(targetType);
            }
            if (isMapType(targetType)) {
                validateExpr(expr.index, context, mapKeyType(targetType));
                return mapValueType(targetType);
            }
            pushError(context, expr.line, expr.col, "type mismatch: expected array/vector/map/string");
            return null;
        }
        case "AddressOfExpr": {
            const targetType = inferLValueType(expr.target, context);
            return targetType === null ? null : { kind: "PointerType", pointeeType: targetType };
        }
        case "DerefExpr": {
            const ptrType = inferExprType(expr.pointer, context);
            if (ptrType === null)
                return null;
            if (ptrType.kind !== "PointerType") {
                pushError(context, expr.line, expr.col, "type mismatch: expected pointer");
                return null;
            }
            return ptrType.pointeeType;
        }
        case "TemplateIdExpr":
            pushError(context, expr.line, expr.col, `'${typeToString({ kind: "NamedType", name: expr.template })}' does not name a value`);
            return null;
        case "AssignExpr": {
            const targetType = inferLValueType(expr.target, context);
            let valueType;
            if (expr.operator === "=") {
                valueType = validateExpr(expr.value, context, targetType ?? undefined);
            }
            else if (targetType !== null && isPointerType(targetType)) {
                valueType = validateExpr(expr.value, context, "int");
            }
            else {
                valueType = validateExpr(expr.value, context);
            }
            if (expr.operator !== "=") {
                if (targetType !== null && isPointerType(targetType)) {
                    if (expr.operator !== "+=" && expr.operator !== "-=") {
                        pushError(context, expr.line, expr.col, "type mismatch: expected numeric");
                    }
                    if (valueType !== null && !isIntType(valueType)) {
                        pushError(context, expr.line, expr.col, "type mismatch: expected int");
                    }
                }
                else {
                    if (targetType !== null && !isNumericType(targetType)) {
                        pushError(context, expr.line, expr.col, "type mismatch: expected numeric");
                    }
                    if (valueType !== null && !isNumericType(valueType)) {
                        pushError(context, expr.line, expr.col, "type mismatch: expected numeric");
                    }
                }
            }
            return targetType;
        }
        case "ConditionalExpr": {
            validateConditionExpr(expr.condition, context);
            const thenType = validateExpr(expr.thenExpr, context);
            const elseType = validateExpr(expr.elseExpr, context);
            const resultType = resolveConditionalType(thenType, elseType, expr.line, expr.col, (line, col, msg) => pushError(context, line, col, msg));
            expr.resolvedType = resultType;
            return resultType;
        }
        case "UnaryExpr": {
            const operandType = inferExprType(expr.operand, context);
            if (expr.operator === "!") {
                if (operandType !== null && !isBoolType(operandType)) {
                    pushError(context, expr.line, expr.col, "type mismatch: expected bool");
                }
                return { kind: "PrimitiveType", name: "bool" };
            }
            if (expr.operator === "-") {
                if (operandType !== null && !isNumericType(operandType)) {
                    pushError(context, expr.line, expr.col, "type mismatch: expected numeric");
                }
                return operandType !== null && isDoubleType(operandType)
                    ? { kind: "PrimitiveType", name: "double" }
                    : preserveIntLongLong(operandType, null);
            }
            if (expr.operator === "~") {
                if (operandType !== null && !isIntType(operandType)) {
                    pushError(context, expr.line, expr.col, "type mismatch: expected int");
                }
                return preserveIntLongLong(operandType, null);
            }
            if (!isAssignableExpr(expr.operand)) {
                pushError(context, expr.line, expr.col, "increment/decrement target must be a variable");
            }
            if (operandType !== null && !isIntType(operandType) && !isPointerType(operandType)) {
                pushError(context, expr.line, expr.col, "type mismatch: expected int or pointer");
            }
            return operandType !== null && isPointerType(operandType)
                ? operandType
                : preserveIntLongLong(operandType, null);
        }
        case "BinaryExpr": {
            const left = inferExprType(expr.left, context);
            const right = inferExprType(expr.right, context);
            return inferBinaryType(expr, left, right, (line, col, msg) => pushError(context, line, col, msg));
        }
        case "CallExpr":
            return validateCall(expr.callee, expr.args, expr.line, expr.col, context);
        case "TemplateCallExpr":
            return validateTemplateCall(expr, context, validateExpr, inferExprType, validateArgumentAgainstParam, validateFunction);
        case "MemberAccessExpr":
            return validateMemberAccess(expr.receiver, expr.member, expr.line, expr.col, context, validateExpr, inferExprType);
        case "MethodCallExpr":
            return validateMethodCall(expr.receiver, expr.method, expr.args, expr.line, expr.col, context, validateExpr, inferExprType);
        case "CastExpr": {
            const operandType = validateExpr(expr.operand, context);
            if (operandType !== null && !isNumericType(operandType) && !isBoolType(operandType)) {
                pushError(context, expr.line, expr.col, `cannot cast type '${typeToString(operandType)}'`);
            }
            const target = expr.castType;
            if (target.name === "void" || target.name === "string") {
                pushError(context, expr.line, expr.col, `invalid cast target type '${target.name}'`);
            }
            return expr.castType;
        }
        case "InitListExpr":
            for (const elem of expr.elements)
                validateExpr(elem, context);
            return null;
    }
}
function validateCall(callee, args, line, col, context) {
    const fn = context.functions.get(callee);
    if (fn !== undefined) {
        if (args.length < fn.params.length) {
            pushError(context, line, col, `too few arguments to function '${callee}'`);
        }
        else if (args.length > fn.params.length) {
            pushError(context, line, col, `too many arguments to function '${callee}'`);
        }
        for (let i = 0; i < args.length; i += 1) {
            const arg = args[i];
            const param = fn.params[i];
            if (arg === undefined)
                continue;
            validateArgumentAgainstParam(arg, param?.type, context);
        }
        return fn.returnType;
    }
    const templateFn = context.templateFunctions.get(callee);
    if (templateFn !== undefined) {
        return validateTemplateFunctionCall(templateFn, args, line, col, context, validateExpr, inferExprType, validateArgumentAgainstParam, validateFunction);
    }
    const builtin = validateBuiltinCall(callee, args, line, col, context, validateExpr, inferExprType);
    if (builtin !== undefined) {
        return builtin;
    }
    pushError(context, line, col, `'${callee}' was not declared in this scope`);
    for (const arg of args) {
        validateExpr(arg, context);
    }
    return null;
}
function resolveSymbol(name, line, col, context) {
    for (let i = context.scopes.length - 1; i >= 0; i -= 1) {
        const scope = context.scopes[i];
        if (scope?.has(name)) {
            return scope.get(name) ?? null;
        }
    }
    pushError(context, line, col, `'${name}' was not declared in this scope`);
    return null;
}
function defineSymbol(name, type, line, col, context) {
    const scope = context.scopes[context.scopes.length - 1];
    if (scope === undefined)
        return;
    if (scope.has(name)) {
        pushError(context, line, col, `redefinition of '${name}'`);
        return;
    }
    scope.set(name, type);
}
function pushScope(context) {
    context.scopes.push(new Map());
}
function popScope(context) {
    context.scopes.pop();
}
function validateLoopBody(statements, context) {
    context.loopDepth += 1;
    validateBlock(statements, context);
    context.loopDepth -= 1;
}
function normalizeExpectedType(expected) {
    if (expected === "bool")
        return { kind: "PrimitiveType", name: "bool" };
    if (expected === "int")
        return { kind: "PrimitiveType", name: "int" };
    return expected;
}
function validateTypeNode(type, line, col, context) {
    switch (type.kind) {
        case "PrimitiveType":
        case "NamedType":
            return;
        case "ArrayType":
            validateTypeNode(type.elementType, line, col, context);
            return;
        case "PointerType":
            validateTypeNode(type.pointeeType, line, col, context);
            return;
        case "ReferenceType":
            validateTypeNode(type.referredType, line, col, context);
            return;
        case "TemplateInstanceType": {
            const spec = getTemplateTypeSpec(type.template.name);
            const unsupportedSpec = getUnsupportedTemplateTypeSpec(type.template.name);
            if (unsupportedSpec !== null) {
                pushError(context, line, col, "this feature is not supported in this interpreter");
            }
            else if (spec === null) {
                pushError(context, line, col, `'${type.template.name}' is not a supported template type`);
            }
            else if (spec !== null && spec.arity >= 0 && type.templateArgs.length !== spec.arity) {
                pushError(context, line, col, `${type.template.name} requires ${spec.arity.toString()} template argument(s)`);
            }
            if (isMapType(type)) {
                const keyType = mapKeyType(type);
                if (!isPrimitiveType(keyType) ||
                    (keyType.name !== "int" && keyType.name !== "long long" && keyType.name !== "string")) {
                    pushError(context, line, col, "map key type must be int, long long, or string");
                }
            }
            for (const templateArg of type.templateArgs) {
                validateTypeNode(templateArg, line, col, context);
            }
        }
    }
}
function inferLValueType(expr, context) {
    if (!isAssignableExpr(expr)) {
        pushError(context, expr.line, expr.col, "expression is not assignable");
        return null;
    }
    return inferExprType(expr, context);
}
function validateReferenceBinding(expr, expected, context, message = "reference initializer must be an lvalue") {
    const actual = validateExpr(expr, context);
    if (!isAssignableExpr(expr)) {
        pushError(context, expr.line, expr.col, message);
        return;
    }
    if (actual !== null && !isAssignable(actual, expected)) {
        pushError(context, expr.line, expr.col, `cannot convert '${typeToString(actual)}' to '${typeToString(expected)}'`);
    }
}
function validateArgumentAgainstParam(arg, paramType, context) {
    if (paramType === undefined) {
        validateExpr(arg, context);
        return;
    }
    if (isReferenceType(paramType)) {
        validateReferenceBinding(arg, paramType.referredType, context, "reference argument must be an lvalue");
        return;
    }
    if (isPointerType(paramType) &&
        arg.kind === "Literal" &&
        arg.valueType === "int" &&
        arg.value === 0n) {
        return;
    }
    validateExpr(arg, context, paramType);
}
function getIterableElementType(sourceType, line, col, context) {
    if (isArrayType(sourceType) || isVectorType(sourceType)) {
        return isArrayType(sourceType) ? sourceType.elementType : vectorElementType(sourceType);
    }
    if (isMapType(sourceType)) {
        return pairType(mapKeyType(sourceType), mapValueType(sourceType));
    }
    if (isStringType(sourceType)) {
        return { kind: "PrimitiveType", name: "char" };
    }
    pushError(context, line, col, "range-based for requires array, vector, map, or string");
    return null;
}
function pushError(context, line, col, message) {
    context.errors.push({ line, col, message });
}

function compile(source) {
    const preprocessed = preprocess(source);
    if (!preprocessed.ok) {
        return { ok: false, errors: preprocessed.errors };
    }
    const lexed = lex(preprocessed.source);
    if (!lexed.ok) {
        return { ok: false, errors: lexed.errors };
    }
    const parsed = parse(lexed.tokens);
    if (!parsed.ok) {
        return parsed;
    }
    const errors = validateProgram(parsed.program);
    if (errors.length > 0) {
        return { ok: false, errors };
    }
    return parsed;
}
function runCompiled(program, input = "") {
    return runProgram(program, input);
}
function compileAndRun(source, input = "", filename = DEFAULT_SOURCE_FILENAME) {
    const compiled = compile(source);
    if (!compiled.ok) {
        return {
            status: "error",
            output: { stdout: "", stderr: "" },
            error: createCompileErrorInfo(compiled.errors, filename),
            debugInfo: {
                currentLine: compiled.errors[0]?.line ?? 1,
                callStack: [],
                localVars: [],
                globalVars: [],
                arrays: [],
                watchList: [],
                input: {
                    tokens: input
                        .split(/\s+/)
                        .map((v) => v.trim())
                        .filter((v) => v.length > 0),
                    nextIndex: 0,
                },
                executionRange: null,
            },
            stepCount: 0,
        };
    }
    const runResult = runCompiled(compiled.program, input);
    return runResult;
}

class DebugSession {
    constructor(source, input = "") {
        this.breakpoints = new Set();
        this.source = source;
        this.input = input;
        this.state = {
            status: "ready",
            currentLine: 1,
            callStack: [],
            output: { stdout: "", stderr: "" },
            error: null,
            localVars: [],
            globalVars: [],
            arrays: [],
            watchList: [],
            input: {
                tokens: this.tokenizeInput(input),
                nextIndex: 0,
            },
            executionRange: null,
            stepCount: 0,
            pauseReason: null,
        };
    }
    setBreakpoint(line) {
        this.breakpoints.add(line);
        return this.state;
    }
    removeBreakpoint(line) {
        this.breakpoints.delete(line);
        return this.state;
    }
    listBreakpoints() {
        return Array.from(this.breakpoints).sort((left, right) => left - right);
    }
    stepInto() {
        return this.resume({ kind: "stepInto" });
    }
    stepOver() {
        return this.resume({ kind: "stepOver", baseDepth: Math.max(1, this.state.callStack.length) });
    }
    stepOut() {
        return this.resume({ kind: "stepOut", baseDepth: this.state.callStack.length });
    }
    run() {
        return this.resume({ kind: "run", breakpoints: new Set(this.breakpoints) });
    }
    traceStatements(onStatement, maxSteps = 80000) {
        const compiled = compile(this.source);
        if (!compiled.ok) {
            const state = {
                status: "error",
                currentLine: compiled.errors[0]?.line ?? 1,
                callStack: [],
                output: { stdout: "", stderr: "" },
                error: createCompileErrorInfo(compiled.errors, DEFAULT_SOURCE_FILENAME),
                localVars: [],
                globalVars: [],
                arrays: [],
                watchList: [],
                input: { tokens: [], nextIndex: 0 },
                executionRange: null,
                stepCount: 0,
                pauseReason: null,
            };
            this.state = state;
            return { state, limited: false };
        }
        let limited = false;
        const result = runProgram(compiled.program, this.input, {
            statementDebug: true,
            onStep: (step) => {
                if (step.stepCount > maxSteps) {
                    limited = true;
                    return "pause";
                }
                if (step.kind !== "statement" || !step.debugInfo) return;
                const action = onStatement({
                    status: "paused",
                    currentLine: step.debugInfo.currentLine,
                    callStack: step.debugInfo.callStack,
                    output: { stdout: "", stderr: "" },
                    error: null,
                    localVars: step.debugInfo.localVars,
                    globalVars: step.debugInfo.globalVars,
                    arrays: step.debugInfo.arrays,
                    watchList: [],
                    input: step.debugInfo.input,
                    executionRange: step.debugInfo.executionRange,
                    stepCount: step.stepCount,
                    pauseReason: "step",
                });
                if (action === "pause") return "pause";
            },
        });
        const state = buildDebugState(result, limited ? "limit" : result.status === "paused" ? "step" : null, result.stepCount);
        this.state = state;
        return { state, limited };
    }
    pause() {
        if (this.state.status === "running") {
            this.state = {
                ...this.state,
                status: "paused",
            };
        }
        return this.state;
    }
    getState() {
        return this.state;
    }
    resume(mode) {
        const compiled = compile(this.source);
        if (!compiled.ok) {
            this.state = {
                status: "error",
                currentLine: compiled.errors[0]?.line ?? 1,
                callStack: [],
                output: { stdout: "", stderr: "" },
                error: createCompileErrorInfo(compiled.errors, DEFAULT_SOURCE_FILENAME),
                localVars: [],
                globalVars: [],
                arrays: [],
                watchList: [],
                input: {
                    tokens: this.tokenizeInput(this.input),
                    nextIndex: 0,
                },
                executionRange: null,
                stepCount: 0,
                pauseReason: null,
            };
            return this.state;
        }
        const previousStepCount = this.state.stepCount;
        let pauseReason = null;
        const result = runProgram(compiled.program, this.input, {
            onStep: (step) => {
                if (step.stepCount <= previousStepCount) {
                    return;
                }
                if (mode.kind === "run" && step.kind === "statement" && mode.breakpoints.has(step.line)) {
                    pauseReason = "breakpoint";
                    return "pause";
                }
                if (mode.kind === "stepInto") {
                    pauseReason = "step";
                    return "pause";
                }
                if (mode.kind === "stepOver") {
                    if (step.callStack.length < mode.baseDepth) {
                        pauseReason = "step";
                        return "pause";
                    }
                    if (step.callStack.length === mode.baseDepth && step.kind === "statement") {
                        pauseReason = "step";
                        return "pause";
                    }
                    return;
                }
                if (mode.kind !== "stepOut") {
                    return;
                }
                if (mode.baseDepth <= 1) {
                    return;
                }
                if (step.callStack.length < mode.baseDepth) {
                    pauseReason = "step";
                    return "pause";
                }
                return;
            },
        });
        this.state = buildDebugState(result, pauseReason, result.stepCount);
        return this.state;
    }
    tokenizeInput(input) {
        return input
            .split(/\s+/)
            .map((v) => v.trim())
            .filter((v) => v.length > 0);
    }
}

export { DebugSession, compile, compileAndRun, formatCompileErrors, formatRuntimeError, runCompiled };
//# sourceMappingURL=index.esm.js.map
