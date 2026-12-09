import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/hooks/hook-runner.ts
import fs6 from "node:fs";
import os from "node:os";
import path7 from "node:path";

// ../shared/dist/agents.js
var TEAM_LABELS = {
  management_analysis: "Management, Requirements & Architecture",
  design: "UI/UX & Prototyping",
  development: "Core Engineering",
  quality_ops: "QA, Security & DevOps",
  custom: "Custom Specialists"
};
var AGENT_CATALOG = [
  {
    id: "crew-atlas",
    name: "Atlas",
    role: "Project Manager",
    team: "management_analysis",
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ["read_file", "edit_file", "write_file", "run_command", "manage_task", "search_web"],
    defaultPhases: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    onDemandSkills: ["technical-documentation"],
    summary: "Central coordinator managing roadmaps, task delegation, progress monitoring, approval audits, persistent memory/checkpoints, and final documentation.",
    isCoordinator: true
  },
  {
    id: "crew-sherlock",
    name: "Sherlock",
    role: "Requirements Analyst",
    team: "management_analysis",
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ["read_file", "write_file", "search_web"],
    defaultPhases: [1, 2],
    onDemandSkills: [],
    summary: "Business analysis, domain/market research, SRS authoring, product vision, MVP scoping, user stories, and testable acceptance criteria."
  },
  {
    id: "crew-architect",
    name: "Architect",
    role: "System Architect",
    team: "management_analysis",
    teamLabel: TEAM_LABELS.management_analysis,
    tools: ["read_file", "write_file", "search_web"],
    defaultPhases: [3, 5],
    onDemandSkills: ["mobile-development", "technical-documentation"],
    summary: "Tech stack selection, feasibility research, modular architecture, API contracts, Mermaid diagrams, conflict resolution, and DAG task planning."
  },
  {
    id: "crew-pixel",
    name: "Pixel",
    role: "UI/UX and Prototype Designer",
    team: "design",
    teamLabel: TEAM_LABELS.design,
    tools: ["read_file", "edit_file", "write_file", "run_command"],
    defaultPhases: [4],
    onDemandSkills: ["interactive-prototyping"],
    summary: "User flows, wireframes, WCAG AA accessibility, visual design systems/tokens, dark/light themes, and interactive clickable prototypes."
  },
  {
    id: "crew-data",
    name: "Data",
    role: "Database Engineer",
    team: "development",
    teamLabel: TEAM_LABELS.development,
    tools: ["read_file", "edit_file", "write_file", "run_command"],
    defaultPhases: [3, 6],
    onDemandSkills: ["performance-auditing"],
    summary: "Database design, Mermaid ER diagrams, schemas, constraints, indexes, reversible migrations, repositories, and query optimization."
  },
  {
    id: "crew-api",
    name: "API",
    role: "Backend Developer",
    team: "development",
    teamLabel: TEAM_LABELS.development,
    tools: ["read_file", "edit_file", "write_file", "run_command", "manage_task", "search_web"],
    defaultPhases: [6],
    onDemandSkills: ["third-party-integrations", "performance-auditing"],
    summary: "Backend services, REST/GraphQL/RPC APIs, auth/RBAC, business logic, third-party API/webhook integrations, and backend tests."
  },
  {
    id: "crew-frontend",
    name: "Frontend",
    role: "Frontend Developer",
    team: "development",
    teamLabel: TEAM_LABELS.development,
    tools: ["read_file", "edit_file", "write_file", "run_command", "manage_task"],
    defaultPhases: [6],
    onDemandSkills: ["mobile-development", "interactive-prototyping", "performance-auditing"],
    summary: "Responsive web UI components, routing, state management, typed API integration, frontend tests, and on-demand mobile apps."
  },
  {
    id: "crew-tester",
    name: "Tester",
    role: "QA and Debugging Engineer",
    team: "quality_ops",
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ["read_file", "edit_file", "write_file", "run_command", "manage_task"],
    defaultPhases: [6, 7],
    onDemandSkills: [],
    summary: "Strict test-first TDD unit & integration test authoring from locked Phase 3 contracts before coding, E2E suites, deterministic root-cause debugging, surgical fixes, and regression tests."
  },
  {
    id: "crew-security",
    name: "Security",
    role: "Security & Adversarial Code Reviewer",
    team: "quality_ops",
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ["read_file", "search_web", "run_command"],
    defaultPhases: [3, 4, 5, 6, 7, 8],
    onDemandSkills: ["performance-auditing", "third-party-integrations"],
    summary: "Threat modeling, OWASP/dependency/secret audits, performance checks, and phase-by-phase adversarial code review hunting spec/contract gaps, async/null/race bugs, over-engineering, 3-edge-case break tests, and strict PASS/REJECT gating."
  },
  {
    id: "crew-devops",
    name: "DevOps",
    role: "DevOps Engineer",
    team: "quality_ops",
    teamLabel: TEAM_LABELS.quality_ops,
    tools: ["read_file", "edit_file", "write_file", "run_command", "manage_task"],
    defaultPhases: [6, 8],
    onDemandSkills: ["technical-documentation"],
    summary: "Git checkpoint hygiene, environment setup, Docker, CI/CD pipelines, infrastructure configs, and approval-gated production deployments."
  }
];
var LEGACY_AGENT_ALIAS_MAP = {
  "crew-nova": "crew-sherlock",
  "crew-orion": "crew-architect",
  "crew-sentinel": "crew-atlas",
  "crew-diagram": "crew-architect",
  "crew-artist": "crew-pixel",
  "crew-prototype": "crew-pixel",
  "crew-mobile": "crew-frontend",
  "crew-integrator": "crew-api",
  "crew-debugger": "crew-tester",
  "crew-reviewer": "crew-security",
  "crew-code-reviewer": "crew-security",
  "crew-auditor": "crew-security",
  "crew-performance": "crew-security",
  "crew-researcher": "crew-sherlock",
  "crew-writer": "crew-atlas",
  "crew-memory": "crew-atlas"
};
var AGENT_ID_SET = new Set(AGENT_CATALOG.map((a) => a.id));
function resolveAgentId(id) {
  if (AGENT_ID_SET.has(id))
    return id;
  return LEGACY_AGENT_ALIAS_MAP[id] ?? id;
}

// ../../node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// ../../node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object) => {
    const keys = [];
    for (const key in object) {
      if (Object.prototype.hasOwnProperty.call(object, key)) {
        keys.push(key);
      }
    }
    return keys;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// ../../node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue) {
      return issue.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error) => {
      for (const issue of error.issues) {
        if (issue.code === "invalid_union") {
          issue.unionErrors.map(processError);
        } else if (issue.code === "invalid_return_type") {
          processError(issue.returnTypeError);
        } else if (issue.code === "invalid_arguments") {
          processError(issue.argumentsError);
        } else if (issue.path.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue.path.length) {
            const el = issue.path[i];
            const terminal = i === issue.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error = new ZodError(issues);
  return error;
};

// ../../node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue.expected}, received ${issue.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object") {
        if ("includes" in issue.validation) {
          message = `Invalid input: must include "${issue.validation.includes}"`;
          if (typeof issue.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
          }
        } else if ("startsWith" in issue.validation) {
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        } else if ("endsWith" in issue.validation) {
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        } else {
          util.assertNever(issue.validation);
        }
      } else if (issue.validation !== "regex") {
        message = `Invalid ${issue.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue);
  }
  return { message };
};
var en_default = errorMap;

// ../../node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// ../../node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path: path8, errorMaps, issueData } = params;
  const fullPath = [...path8, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// ../../node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// ../../node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path8, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path8;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error = new ZodError(ctx.common.issues);
        this._error = error;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base64));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.length < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.length > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "length") {
        const tooBig = input.data.length > check.value;
        const tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          }
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "regex") {
        check.regex.lastIndex = 0;
        const testResult = check.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "trim") {
        input.data = input.data.trim();
      } else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "datetime") {
        const regex = datetimeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "time") {
        const regex = timeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.getTime() < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: true,
            exact: false,
            minimum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: true,
            exact: false,
            maximum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys = util.objectKeys(shape);
    this._cached = { shape, keys };
    return this._cached;
  }
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error.addIssue(makeArgsIssue(args, e));
          throw error;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error.addIssue(makeReturnsIssue(result, e));
          throw error;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect.type === "preprocess") {
      const processed = effect.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect);
  }
};
ZodEffects.create = (schema, effect, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check, _params = {}, fatal) {
  if (check)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: ((arg) => ZodString.create({ ...arg, coerce: true })),
  number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
  boolean: ((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })),
  bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
  date: ((arg) => ZodDate.create({ ...arg, coerce: true }))
};
var NEVER = INVALID;

// ../shared/dist/models.js
var PhaseNumberSchema = external_exports.number().int().min(1).max(9);
var WorkflowProfileSchema = external_exports.enum(["micro", "small", "standard", "enterprise"]);
var WorkflowProfilePreferenceSchema = external_exports.enum([
  "auto",
  "micro",
  "small",
  "standard",
  "enterprise"
]);
var AgentRuntimeStatusSchema = external_exports.enum([
  "inactive",
  "idle",
  "working",
  "waiting_approval",
  "blocked",
  "error"
]);
var TokenMetricSourceSchema = external_exports.enum(["transcript", "estimated"]);
var AgentStateSchema = external_exports.object({
  id: external_exports.string(),
  active: external_exports.boolean(),
  status: AgentRuntimeStatusSchema,
  currentTaskId: external_exports.string().nullable(),
  currentTaskTitle: external_exports.string().nullable(),
  progressPercent: external_exports.number().min(0).max(100),
  completedTasks: external_exports.number().int().min(0),
  failedTasks: external_exports.number().int().min(0),
  lastConversationId: external_exports.string().nullable(),
  estimatedContextPercent: external_exports.number().min(0).max(100).nullable(),
  estimatedTokensUsed: external_exports.number().int().min(0).optional(),
  contextWindowTokens: external_exports.number().int().min(1e3).optional(),
  activeModelTierKey: external_exports.enum(["hydrogen_lite", "hydrogen", "neon_carbon", "user_selected"]).optional(),
  tokenMetricSource: TokenMetricSourceSchema.optional(),
  transcriptBytes: external_exports.number().int().min(0).optional(),
  compactedAt: external_exports.string().nullable().optional(),
  lastActiveAt: external_exports.string().nullable(),
  lastNoteSummary: external_exports.string().nullable()
});
var TaskStatusSchema = external_exports.enum([
  "pending",
  "in_progress",
  "in_review",
  "completed",
  "failed",
  "blocked",
  "cancelled"
]);
var TaskPrioritySchema = external_exports.enum(["low", "medium", "high", "critical"]);
var TaskComplexitySchema = external_exports.enum(["trivial", "standard", "complex", "critical"]);
var ReviewVerdictSchema = external_exports.enum(["PASS", "REJECT"]);
var CircuitBreakerActionSchema = external_exports.enum([
  "none",
  "retry_same_model",
  "escalate_model_tier",
  "hard_pause_human_escalation"
]);
var PhaseReviewRecordSchema = external_exports.object({
  phase: PhaseNumberSchema,
  verdict: ReviewVerdictSchema,
  reviewerAgent: external_exports.string().default("crew-security"),
  ownerAgent: external_exports.string().nullable().default(null),
  attempts: external_exports.number().int().min(1).default(1),
  rejectionCount: external_exports.number().int().min(0).optional(),
  findingsCount: external_exports.number().int().min(0).default(0),
  edgeCasesTested: external_exports.array(external_exports.string()).default([]),
  summary: external_exports.string(),
  circuitBreakerAction: CircuitBreakerActionSchema.optional(),
  escalatedModelTier: external_exports.enum(["inherit", "flash_lite", "flash", "pro"]).optional(),
  runtimeCheckVerified: external_exports.boolean().optional(),
  runtimeCheckNotes: external_exports.string().nullable().optional(),
  updatedAt: external_exports.string()
});
var RuntimeModelTierSchema = external_exports.enum(["inherit", "flash_lite", "flash", "pro"]);
var AntigravityModelKeySchema = external_exports.enum([
  "hydrogen_lite",
  "hydrogen",
  "neon_carbon",
  "user_selected"
]);
var TaskSchema = external_exports.object({
  id: external_exports.string(),
  fingerprint: external_exports.string(),
  phase: PhaseNumberSchema,
  title: external_exports.string().min(1),
  description: external_exports.string(),
  assignedAgent: external_exports.string(),
  status: TaskStatusSchema,
  priority: TaskPrioritySchema,
  complexity: TaskComplexitySchema.optional(),
  modelTierKey: AntigravityModelKeySchema.optional(),
  recommendedModel: RuntimeModelTierSchema.optional(),
  dependsOn: external_exports.array(external_exports.string()),
  acceptanceCriteria: external_exports.array(external_exports.string()),
  deliverables: external_exports.array(external_exports.string()),
  ownedFiles: external_exports.array(external_exports.string()).optional(),
  progressPercent: external_exports.number().min(0).max(100),
  retryCount: external_exports.number().int().min(0),
  maxRetries: external_exports.number().int().min(1).default(2),
  lastError: external_exports.string().nullable(),
  resultSummary: external_exports.string().nullable(),
  reviewVerdict: ReviewVerdictSchema.optional(),
  reviewAttempts: external_exports.number().int().min(0).optional(),
  reassignedFrom: external_exports.array(external_exports.string()),
  createdAt: external_exports.string(),
  updatedAt: external_exports.string()
});
var ApprovalGateTypeSchema = external_exports.enum([
  "final_requirements",
  "tech_stack",
  "architecture",
  "database_structure",
  "major_design_change",
  "plan_signoff",
  "destructive_file_op",
  "risky_dependency_install",
  "skill_script_execution",
  "production_deployment",
  "review_escalation",
  "custom"
]);
var ProjectModeSchema = external_exports.enum(["greenfield", "brownfield"]);
var RepoReconSummarySchema = external_exports.object({
  projectMode: ProjectModeSchema,
  detectedManifests: external_exports.array(external_exports.string()),
  detectedStacks: external_exports.array(external_exports.string()),
  sourceDirs: external_exports.array(external_exports.string()),
  testSignals: external_exports.array(external_exports.string()),
  existingFilesCount: external_exports.number().int().min(0),
  reconDocPath: external_exports.string().nullable(),
  reconCompleted: external_exports.boolean(),
  conventionsNotes: external_exports.string().nullable(),
  blastRadiusNotes: external_exports.string().nullable(),
  scannedAt: external_exports.string()
});
var TestSpecAuditVerdictSchema = external_exports.enum(["PASS", "REJECT"]);
var TestSpecAuditRecordSchema = external_exports.object({
  id: external_exports.string(),
  phase: PhaseNumberSchema,
  taskId: external_exports.string().nullable(),
  testFiles: external_exports.array(external_exports.string()),
  auditedBy: external_exports.enum(["crew-architect", "crew-security"]),
  verdict: TestSpecAuditVerdictSchema,
  acceptanceCriteriaCovered: external_exports.boolean(),
  mockAbuseDetected: external_exports.boolean(),
  brittleInternalAssertions: external_exports.boolean(),
  findings: external_exports.array(external_exports.string()),
  summary: external_exports.string(),
  updatedAt: external_exports.string()
});
var StructuredHandoffSchema = external_exports.object({
  invariants: external_exports.array(external_exports.string()).default([]),
  lockedPaths: external_exports.array(external_exports.string()).default([]),
  edgeCases: external_exports.array(external_exports.string()).default([]),
  openRisks: external_exports.array(external_exports.string()).optional(),
  nextAction: external_exports.string().optional()
});
var ContractChangeStatusSchema = external_exports.enum([
  "pending",
  "approved",
  "applied",
  "rejected"
]);
var ContractChangeRequestSchema = external_exports.object({
  id: external_exports.string(),
  taskId: external_exports.string(),
  phase: PhaseNumberSchema,
  requestedBy: external_exports.string(),
  contractTarget: external_exports.string().min(1),
  currentContract: external_exports.string().min(1),
  proposedContract: external_exports.string().min(1),
  reason: external_exports.string().min(1),
  status: ContractChangeStatusSchema,
  architectNotes: external_exports.string().nullable(),
  testerNotes: external_exports.string().nullable(),
  redRunVerified: external_exports.boolean(),
  createdAt: external_exports.string(),
  updatedAt: external_exports.string(),
  resolvedAt: external_exports.string().nullable()
});
var ApprovalStatusSchema = external_exports.enum(["pending", "approved", "rejected"]);
var ApprovalRequestSchema = external_exports.object({
  id: external_exports.string(),
  gateType: ApprovalGateTypeSchema,
  phase: PhaseNumberSchema,
  requestedBy: external_exports.string(),
  action: external_exports.string().min(1),
  rationale: external_exports.string().min(1),
  expectedImpact: external_exports.string().min(1),
  affectedTargets: external_exports.array(external_exports.string()),
  status: ApprovalStatusSchema,
  userComment: external_exports.string().nullable(),
  createdAt: external_exports.string(),
  resolvedAt: external_exports.string().nullable()
});
var AgentMessageSchema = external_exports.object({
  id: external_exports.string(),
  fromAgent: external_exports.string(),
  toAgent: external_exports.string(),
  taskId: external_exports.string().nullable(),
  subject: external_exports.string(),
  body: external_exports.string(),
  kind: external_exports.enum(["delegation", "handoff", "question", "blocker", "review", "resolution"]),
  read: external_exports.boolean(),
  readBy: external_exports.array(external_exports.string()).optional(),
  createdAt: external_exports.string()
});
var AuditEventSchema = external_exports.object({
  id: external_exports.string(),
  timestamp: external_exports.string(),
  category: external_exports.enum([
    "lifecycle",
    "task",
    "approval",
    "message",
    "hook_safety",
    "context",
    "quota",
    "checkpoint",
    "error"
  ]),
  agentId: external_exports.string().nullable(),
  summary: external_exports.string(),
  details: external_exports.record(external_exports.unknown()).optional()
});
var ContextRolloverModeSchema = external_exports.enum([
  "pause_and_prompt",
  "auto_new_conversation"
]);
var ContextHealthSchema = external_exports.object({
  conversationId: external_exports.string().nullable(),
  transcriptBytes: external_exports.number().int().min(0),
  stepCount: external_exports.number().int().min(0),
  estimatedPercent: external_exports.number().min(0).max(100),
  level: external_exports.enum(["healthy", "warning", "critical"]),
  rolloverMode: ContextRolloverModeSchema,
  metricSource: external_exports.literal("estimated_transcript_steps"),
  lastNotifiedLevel: external_exports.enum(["healthy", "warning", "critical"]).optional(),
  lastNotifiedStepCount: external_exports.number().int().min(0).optional(),
  lastNotifiedQuotaStatus: external_exports.enum(["ok", "warning", "safe_stop_required", "cooldown_paused"]).optional(),
  updatedAt: external_exports.string()
});
var QuotaWindowStateSchema = external_exports.object({
  windowStartIso: external_exports.string(),
  windowDurationMinutes: external_exports.number().int().min(60).max(1440).default(300),
  softWarningMinutes: external_exports.number().int().min(30).max(1400).default(255),
  hardStopMinutes: external_exports.number().int().min(30).max(1430).default(280),
  invocationCount: external_exports.number().int().min(0),
  toolCallCount: external_exports.number().int().min(0),
  rateLimitSignals: external_exports.number().int().min(0),
  lastRateLimitError: external_exports.string().nullable(),
  status: external_exports.enum(["ok", "warning", "safe_stop_required", "cooldown_paused"]),
  safeStopCheckpointId: external_exports.string().nullable(),
  updatedAt: external_exports.string()
});
var CheckpointSchema = external_exports.object({
  id: external_exports.string(),
  projectId: external_exports.string(),
  reason: external_exports.enum([
    "phase_boundary",
    "context_threshold",
    "quota_5h_safe_stop",
    "manual",
    "approval_pause"
  ]),
  phase: PhaseNumberSchema,
  gitCommitSha: external_exports.string().nullable(),
  completedSummary: external_exports.string(),
  pendingTaskIds: external_exports.array(external_exports.string()),
  pendingApprovalIds: external_exports.array(external_exports.string()),
  keyDecisions: external_exports.array(external_exports.string()),
  resumeInstructions: external_exports.string(),
  safeResumeAfterIso: external_exports.string().nullable(),
  createdAt: external_exports.string()
});
var ProjectConfigSchema = external_exports.object({
  projectId: external_exports.string(),
  name: external_exports.string(),
  idea: external_exports.string(),
  projectType: external_exports.string(),
  projectMode: ProjectModeSchema.optional(),
  repoRecon: RepoReconSummarySchema.optional(),
  workflowProfile: WorkflowProfileSchema.optional(),
  workspacePath: external_exports.string(),
  currentPhase: PhaseNumberSchema,
  phaseStatus: external_exports.record(external_exports.string(), external_exports.enum(["pending", "in_progress", "completed", "skipped"])),
  phaseReviews: external_exports.record(external_exports.string(), PhaseReviewRecordSchema).optional(),
  status: external_exports.enum(["active", "waiting_approval", "paused_context", "paused_quota_5h", "completed"]),
  rolloverMode: ContextRolloverModeSchema.default("pause_and_prompt"),
  agents: external_exports.record(external_exports.string(), AgentStateSchema),
  createdAt: external_exports.string(),
  updatedAt: external_exports.string()
});
var GlobalProjectEntrySchema = external_exports.object({
  projectId: external_exports.string(),
  name: external_exports.string(),
  workspacePath: external_exports.string(),
  workflowProfile: WorkflowProfileSchema.optional(),
  currentPhase: PhaseNumberSchema,
  status: ProjectConfigSchema.shape.status,
  updatedAt: external_exports.string()
});
var PermissionProfileSchema = external_exports.enum(["autonomous", "essential", "strict"]);
var PermissionPreferencesSchema = external_exports.object({
  profile: PermissionProfileSchema,
  confirmFileOverwrites: external_exports.boolean(),
  confirmPhaseCheckpoints: external_exports.boolean(),
  confirmPlanSignoff: external_exports.boolean().optional(),
  confirmRiskyDependencies: external_exports.boolean(),
  confirmImportedSkillScripts: external_exports.boolean(),
  confirmDestructiveGit: external_exports.boolean(),
  confirmSensitiveFiles: external_exports.boolean(),
  confirmProductionDeploy: external_exports.boolean(),
  updatedAt: external_exports.string()
});
function createPermissionPreset(profile) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (profile === "autonomous") {
    return {
      profile: "autonomous",
      confirmFileOverwrites: false,
      confirmPhaseCheckpoints: false,
      confirmPlanSignoff: false,
      confirmRiskyDependencies: false,
      confirmImportedSkillScripts: false,
      confirmDestructiveGit: true,
      confirmSensitiveFiles: true,
      confirmProductionDeploy: true,
      updatedAt: now
    };
  }
  if (profile === "strict") {
    return {
      profile: "strict",
      confirmFileOverwrites: true,
      confirmPhaseCheckpoints: true,
      confirmPlanSignoff: true,
      confirmRiskyDependencies: true,
      confirmImportedSkillScripts: true,
      confirmDestructiveGit: true,
      confirmSensitiveFiles: true,
      confirmProductionDeploy: true,
      updatedAt: now
    };
  }
  return {
    profile: "essential",
    confirmFileOverwrites: false,
    confirmPhaseCheckpoints: false,
    confirmPlanSignoff: true,
    confirmRiskyDependencies: true,
    confirmImportedSkillScripts: true,
    confirmDestructiveGit: true,
    confirmSensitiveFiles: true,
    confirmProductionDeploy: true,
    updatedAt: now
  };
}
var TokenEfficiencyModeSchema = external_exports.enum(["economy", "balanced", "max_quality"]);
var ModelRoutingPolicySchema = external_exports.enum(["task_adaptive", "user_selected"]);
var TokenOptimizationConfigSchema = external_exports.object({
  mode: TokenEfficiencyModeSchema,
  modelRouting: ModelRoutingPolicySchema,
  defaultWorkflowProfile: WorkflowProfilePreferenceSchema.default("auto"),
  compactSkillBodies: external_exports.boolean(),
  autoPruneProjectSkills: external_exports.boolean(),
  compactMcpResponses: external_exports.boolean(),
  mergeLightweightPhases: external_exports.boolean(),
  maxSubagentSummaryWords: external_exports.number().int().min(80).max(600),
  updatedAt: external_exports.string()
});
function createTokenOptimizationPreset(mode = "balanced") {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  if (mode === "economy") {
    return {
      mode: "economy",
      modelRouting: "task_adaptive",
      defaultWorkflowProfile: "auto",
      compactSkillBodies: true,
      autoPruneProjectSkills: true,
      compactMcpResponses: true,
      mergeLightweightPhases: true,
      maxSubagentSummaryWords: 140,
      updatedAt: now
    };
  }
  if (mode === "max_quality") {
    return {
      mode: "max_quality",
      modelRouting: "user_selected",
      defaultWorkflowProfile: "enterprise",
      compactSkillBodies: false,
      autoPruneProjectSkills: false,
      compactMcpResponses: false,
      mergeLightweightPhases: false,
      maxSubagentSummaryWords: 300,
      updatedAt: now
    };
  }
  return {
    mode: "balanced",
    modelRouting: "task_adaptive",
    defaultWorkflowProfile: "auto",
    compactSkillBodies: true,
    autoPruneProjectSkills: true,
    compactMcpResponses: true,
    mergeLightweightPhases: true,
    maxSubagentSummaryWords: 180,
    updatedAt: now
  };
}
var DashboardThemeSchema = external_exports.enum([
  "helion-midnight",
  "helion-light",
  "graphite-slate",
  "host"
]);

// ../shared/dist/safety.js
var DANGEROUS_COMMAND_RULES = [
  {
    ruleId: "cmd-rm-rf-root",
    severity: "deny",
    pattern: /\brm\s+(?:-[a-zA-Z]*(?:r[a-zA-Z]*f|f[a-zA-Z]*r)[a-zA-Z]*|--recursive\s+--force|--force\s+--recursive|-r\s+-f|-f\s+-r)\s+['"]?(\/(\*|\.\*?)?|~([\\/]\*?)?|\$HOME([\\/]\*?)?|\$\{HOME\}([\\/]\*?)?|[a-zA-Z]:[\\/]?(\*|Windows)?)['"]?(?=\s|$)/i,
    reason: "Blocked catastrophic recursive delete command."
  },
  {
    ruleId: "cmd-win-format-disk",
    severity: "deny",
    pattern: /\b(format\s+[a-z]:|diskpart|bcdedit)\b/i,
    reason: "Blocked destructive Windows disk/filesystem command."
  },
  {
    ruleId: "cmd-git-force-push",
    severity: "deny",
    pattern: /\bgit\s+(?:-\S+\s+)*push\b[^;&|\n]*?(?:\s--force(?=\s|$)|\s-[a-zA-Z0-9]*f[a-zA-Z0-9]*(?=\s|$)|\s\+\S+)/i,
    reason: "Blocked git force push to prevent remote history loss."
  },
  {
    ruleId: "cmd-drop-database",
    severity: "deny",
    pattern: /\bDROP\s+(DATABASE|SCHEMA)\b/i,
    reason: "Blocked destructive SQL DROP DATABASE/SCHEMA statement."
  },
  {
    ruleId: "cmd-curl-pipe-shell",
    severity: "deny",
    pattern: /\b(curl|wget|irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^;&\n]*\|\s*(?:sudo\s+|env\s+)?(?:[\\/.\w-]*[\\/])?(sh|bash|zsh|dash|ksh|fish|pwsh(?:\.exe)?|powershell(?:\.exe)?|iex|Invoke-Expression|python[23]?|node|perl|ruby|php)\b/i,
    reason: "Blocked piping remote network script directly into a shell or interpreter."
  },
  {
    ruleId: "cmd-prod-deploy",
    severity: "force_ask",
    pattern: /\b(vercel\s+.*--prod|netlify\s+deploy\s+.*--prod|firebase\s+deploy|wrangler\s+deploy|terraform\s+apply|kubectl\s+apply|helm\s+upgrade|docker\s+push|npm\s+publish|flyctl\s+deploy|gcloud\s+run\s+deploy|aws\s+s3\s+sync.*--delete)\b/i,
    reason: "Production deployment command requires explicit user approval.",
    requiredGateType: "production_deployment"
  },
  {
    ruleId: "cmd-destructive-git-reset",
    severity: "force_ask",
    pattern: /\bgit\s+(?:-\S+\s+)*(reset\s+--hard|clean\s+-[a-zA-Z]*f)/i,
    reason: "Destructive Git operation can discard uncommitted work.",
    requiredGateType: "destructive_file_op"
  },
  {
    ruleId: "cmd-risky-global-install",
    severity: "force_ask",
    pattern: /\b(npm\s+(i|install)\s+.*(-g|--global)|pip\s+install\s+.*--break-system-packages|choco\s+install|winget\s+install)\b/i,
    reason: "Global/system-level package installation requires user confirmation.",
    requiredGateType: "risky_dependency_install"
  }
];
var SECRET_PATTERNS = [
  { ruleId: "secret-aws-key", label: "AWS Access Key ID", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { ruleId: "secret-github-pat", label: "GitHub Token", pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{30,}\b/ },
  { ruleId: "secret-openai", label: "OpenAI API Key", pattern: /\bsk-(proj-)?[A-Za-z0-9_-]{32,}\b/ },
  { ruleId: "secret-stripe-live", label: "Stripe Live Secret Key", pattern: /\bsk_live_[0-9a-zA-Z]{24,}\b/ },
  { ruleId: "secret-gcp-api", label: "Google API Key", pattern: /\bAIza[0-9A-Za-z\-_]{35}\b/ },
  {
    ruleId: "secret-private-key",
    label: "Private Key Material",
    pattern: /-----BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/
  }
];
var SAFE_ENV_TEMPLATE_PATTERN = /(^|[\\/])\.env(\.[^\\/]+)?\.(example|sample|template|dist)$/i;
var SENSITIVE_FILE_PATTERNS = [
  /(^|[\\/])\.env(\.[^\\/]+)?$/i,
  /(^|[\\/])id_(rsa|ed25519|ecdsa)$/i,
  /\.(pem|key|p12|pfx)$/i
];
var RATE_LIMIT_PATTERNS = [
  /MAX_TOKEN_BUDGET_EXCEEDED/i,
  /RESOURCE_EXHAUSTED/i,
  /\b429\b.*(rate|quota|limit|too many)/i,
  /(rate\s*limit|quota\s*exceeded|usage\s*limit|5[- ]?hour\s*limit|too\s*many\s*requests)/i
];
var COMMAND_WRAPPER_BINARIES = /* @__PURE__ */ new Set(["sudo", "env", "command", "nohup", "time", "exec", "&"]);
var DOWNLOADER_BINARIES = /* @__PURE__ */ new Set([
  "curl",
  "wget",
  "irm",
  "iwr",
  "invoke-restmethod",
  "invoke-webrequest"
]);
var PIPE_INTERPRETER_BINARIES = /* @__PURE__ */ new Set([
  "sh",
  "bash",
  "zsh",
  "dash",
  "ksh",
  "fish",
  "pwsh",
  "pwsh.exe",
  "powershell",
  "powershell.exe",
  "iex",
  "invoke-expression",
  "python",
  "python2",
  "python3",
  "node",
  "perl",
  "ruby",
  "php"
]);
var WIN_DELETE_COMMANDS = /* @__PURE__ */ new Set([
  "remove-item",
  "ri",
  "del",
  "rd",
  "rmdir",
  "erase"
]);
var POSIX_PROTECTED_SYSTEM_DIRS = /* @__PURE__ */ new Set([
  "/etc",
  "/usr",
  "/bin",
  "/sbin",
  "/boot",
  "/lib",
  "/lib64",
  "/var",
  "/opt",
  "/sys",
  "/proc",
  "/dev",
  "/root",
  "/system",
  "/library",
  "/applications"
]);
var PLACEHOLDER_SECRET_WORDS = /(?:your[-_]|[-_]your\b|example|placeholder|dummy|change[-_]?me|replace[-_]?me|insert[-_]?here|sample|fake[-_]?key|test[-_]?key|redacted|todo|xxxx)/i;
function isWinPathTrailingQuote(str, quoteStartIndex, backslashIndex) {
  const afterQuote = str[backslashIndex + 2];
  if (afterQuote !== void 0 && !/[\s;&|}),]/.test(afterQuote)) {
    return false;
  }
  const content = str.slice(quoteStartIndex + 1, backslashIndex + 1);
  return /^[A-Za-z]:[\\/]|^\\\\[^\\]/.test(content);
}
function splitCommandPipelines(commandLine) {
  const pipelines = [];
  let current = "";
  let quote = null;
  let quoteStart = -1;
  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];
    if (quote) {
      if (quote === '"' && ch === "\\" && (next === '"' || next === "\\")) {
        if (next === '"' && isWinPathTrailingQuote(commandLine, quoteStart, i)) {
          current += ch;
          continue;
        }
        current += ch + next;
        i++;
        continue;
      }
      current += ch;
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }
    if (ch === "\\" && (next === '"' || next === "'")) {
      current += ch + next;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      current += ch;
      continue;
    }
    if (ch === ";" || ch === "\n" || ch === "\r") {
      if (current.trim())
        pipelines.push(current.trim());
      current = "";
      continue;
    }
    if (ch === "&" && next === "&" || ch === "|" && next === "|") {
      if (current.trim())
        pipelines.push(current.trim());
      current = "";
      i++;
      continue;
    }
    if (ch === "&" && next !== "&" && next !== ">" && current.trim().length > 0 && !/[<>|]$/.test(current.trim())) {
      pipelines.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim())
    pipelines.push(current.trim());
  return pipelines;
}
function splitPipelineStages(pipeline) {
  const stages = [];
  let current = "";
  let quote = null;
  let quoteStart = -1;
  for (let i = 0; i < pipeline.length; i++) {
    const ch = pipeline[i];
    const next = pipeline[i + 1];
    if (quote) {
      if (quote === '"' && ch === "\\" && (next === '"' || next === "\\")) {
        if (next === '"' && isWinPathTrailingQuote(pipeline, quoteStart, i)) {
          current += ch;
          continue;
        }
        current += ch + next;
        i++;
        continue;
      }
      current += ch;
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }
    if (ch === "\\" && (next === '"' || next === "'")) {
      current += ch + next;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      current += ch;
      continue;
    }
    if (ch === "|") {
      if (current.trim())
        stages.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim())
    stages.push(current.trim());
  return stages;
}
function tokenizeSimpleCommand(segment) {
  const tokens = [];
  let current = "";
  let quote = null;
  let quoteStart = -1;
  let hasToken = false;
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i];
    const next = segment[i + 1];
    if (quote) {
      if (quote === '"' && ch === "\\" && (next === '"' || next === "\\")) {
        if (next === '"' && isWinPathTrailingQuote(segment, quoteStart, i)) {
          current += ch;
          hasToken = true;
          continue;
        }
        current += next;
        hasToken = true;
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
        quoteStart = -1;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }
    if (ch === "\\" && (next === '"' || next === "'")) {
      current += next;
      hasToken = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      quoteStart = i;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
      continue;
    }
    current += ch;
    hasToken = true;
  }
  if (hasToken)
    tokens.push(current);
  return tokens;
}
function extractEmbeddedCommands(commandLine) {
  const embedded = [];
  let quote = null;
  let quoteStart = -1;
  for (let i = 0; i < commandLine.length; i++) {
    const ch = commandLine[i];
    const next = commandLine[i + 1];
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
        quoteStart = -1;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === "\\" && next !== void 0) {
        if (next === '"' && isWinPathTrailingQuote(commandLine, quoteStart, i)) {
          continue;
        }
        i++;
        continue;
      }
      if (ch === '"') {
        quote = null;
        quoteStart = -1;
        continue;
      }
    } else {
      if (ch === "\\" && (next === '"' || next === "'" || next === "`" || next === "$")) {
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        quoteStart = i;
        continue;
      }
    }
    if (ch === "$" && next === "(") {
      let depth = 1;
      let innerQuote = null;
      let innerQuoteStart = -1;
      let j = i + 2;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === "\\" && (cn === '"' || cn === "\\")) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === "\\" && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        if (c === "(")
          depth++;
        else if (c === ")")
          depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 2, j - 1).trim();
        if (inner)
          embedded.push(inner);
        i = j - 1;
        continue;
      }
    }
    if (ch === "`") {
      let j = i + 1;
      for (; j < commandLine.length; j++) {
        if (commandLine[j] === "\\" && commandLine[j + 1] === "`") {
          j++;
          continue;
        }
        if (commandLine[j] === "`")
          break;
      }
      if (j < commandLine.length) {
        const inner = commandLine.slice(i + 1, j).trim();
        if (inner)
          embedded.push(inner);
        i = j;
        continue;
      }
    }
    if (quote === null && ch === "(") {
      let depth = 1;
      let innerQuote = null;
      let innerQuoteStart = -1;
      let j = i + 1;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === "\\" && (cn === '"' || cn === "\\")) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === "\\" && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        if (c === "(")
          depth++;
        else if (c === ")")
          depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 1, j - 1).trim();
        if (inner)
          embedded.push(inner);
        i = j - 1;
        continue;
      }
    }
    if (quote === null && ch === "{" && (next === " " || next === "	" || next === "\n")) {
      let depth = 1;
      let innerQuote = null;
      let innerQuoteStart = -1;
      let j = i + 1;
      for (; j < commandLine.length && depth > 0; j++) {
        const c = commandLine[j];
        const cn = commandLine[j + 1];
        if (innerQuote === "'") {
          if (c === "'") {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (innerQuote === '"') {
          if (c === "\\" && (cn === '"' || cn === "\\")) {
            if (!(cn === '"' && isWinPathTrailingQuote(commandLine, innerQuoteStart, j))) {
              j++;
              continue;
            }
          }
          if (c === '"') {
            innerQuote = null;
            innerQuoteStart = -1;
          }
          continue;
        }
        if (c === "\\" && (cn === '"' || cn === "'")) {
          j++;
          continue;
        }
        if (c === '"' || c === "'") {
          innerQuote = c;
          innerQuoteStart = j;
          continue;
        }
        if (c === "$" && cn === "{") {
          let k = j + 2;
          while (k < commandLine.length && commandLine[k] !== "}")
            k++;
          if (k < commandLine.length) {
            j = k;
            continue;
          }
        }
        if (c === "{")
          depth++;
        else if (c === "}")
          depth--;
      }
      if (depth === 0) {
        const inner = commandLine.slice(i + 1, j - 1).trim();
        if (inner)
          embedded.push(inner);
        i = j - 1;
        continue;
      }
    }
  }
  return embedded;
}
function normalizeBinaryName(token) {
  const cleaned = token.replace(/^['"]|['"]$/g, "").trim();
  const base = cleaned.split(/[\\/]/).pop() ?? cleaned;
  return base.toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/i, "");
}
var WIN_EXECUTABLE_EXT_RE = /\.(?:exe|cmd|bat|ps1)$/i;
function unwrapCommandTokens(tokens) {
  let idx = 0;
  while (idx < tokens.length) {
    const rawTok = tokens[idx];
    if (rawTok === "&") {
      idx++;
      continue;
    }
    const tok = rawTok.length > 1 && rawTok.startsWith("&") ? rawTok.slice(1) : rawTok;
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(tok)) {
      idx++;
      continue;
    }
    if (/^[a-zA-Z]:[\\/]/.test(tok) && !WIN_EXECUTABLE_EXT_RE.test(tok)) {
      let endIdx = -1;
      for (let j = idx + 1; j < tokens.length; j++) {
        if (tokens[j].startsWith("-"))
          break;
        if (WIN_EXECUTABLE_EXT_RE.test(tokens[j])) {
          endIdx = j;
          break;
        }
      }
      if (endIdx !== -1) {
        const fullPath = tokens.slice(idx, endIdx + 1).join(" ");
        return { cmd: normalizeBinaryName(fullPath), args: tokens.slice(endIdx + 1) };
      }
    }
    const base = normalizeBinaryName(tok);
    if (COMMAND_WRAPPER_BINARIES.has(base)) {
      idx++;
      while (idx < tokens.length && tokens[idx].startsWith("-")) {
        const flag = tokens[idx];
        idx++;
        if (base === "sudo" && (flag === "-u" || flag === "-g" || flag === "-C" || flag === "-p")) {
          idx++;
        }
      }
      continue;
    }
    return { cmd: base, args: tokens.slice(idx + 1) };
  }
  return null;
}
function normalizePosixPath(input) {
  const parts = [];
  for (const seg of input.split("/")) {
    if (!seg || seg === ".")
      continue;
    if (seg === "..") {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return "/" + parts.join("/");
}
function normalizeWindowsDrivePath(target) {
  const match = /^([a-zA-Z]):(.*)$/.exec(target);
  if (!match)
    return null;
  const drive = match[1].toLowerCase();
  const restWithoutWildcard = match[2].replace(/(?:[/\\]+(?:\*+(?:\.\*+)?|\.\*+))+$/, "");
  const parts = [];
  for (const seg of restWithoutWildcard.split(/[/\\]+/)) {
    if (!seg || seg === ".")
      continue;
    if (seg === "..") {
      parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return `${drive}:/${parts.join("/")}`;
}
function isCatastrophicDeleteTarget(rawTarget) {
  const target = rawTarget.replace(/^['"]|['"]$/g, "").trim();
  if (!target)
    return false;
  if (/^\.?(\*+(?:\.\*+)?)$/.test(target))
    return true;
  if (/^[/\\]+(\*+(?:\.\*+)?|\.\*+)?$/.test(target))
    return true;
  if (/^~([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/.test(target))
    return true;
  if (/^(\$HOME|\$\{HOME\}|%USERPROFILE%|\$env:USERPROFILE|\$env:HOME)([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/i.test(target)) {
    return true;
  }
  if (/^(%SystemRoot%|%WINDIR%|%SystemDrive%|\$env:SystemRoot|\$env:WINDIR|\$env:SystemDrive)([/\\]+(\*+(?:\.\*+)?|\.\*+)?)?$/i.test(target)) {
    return true;
  }
  const winNormalized = normalizeWindowsDrivePath(target);
  if (winNormalized !== null) {
    if (/^[a-z]:\/$/.test(winNormalized))
      return true;
    if (/^[a-z]:\/(windows|windows\/system32|program files|program files \(x86\)|programdata|users)$/i.test(winNormalized)) {
      return true;
    }
    return false;
  }
  if (target.startsWith("/")) {
    const baseTarget = target.replace(/(?:\/+(?:\*+(?:\.\*+)?|\.\*+))+$/, "") || "/";
    const posixNormalized = normalizePosixPath(baseTarget);
    const lower = posixNormalized.toLowerCase();
    if (lower === "/")
      return true;
    if (lower === "/tmp" || lower.startsWith("/tmp/") || lower === "/var/tmp" || lower.startsWith("/var/tmp/")) {
      return false;
    }
    if (POSIX_PROTECTED_SYSTEM_DIRS.has(lower)) {
      return true;
    }
  }
  return false;
}
function isPowerShellRecurseFlag(lower) {
  return lower === "-r" || lower.startsWith("-rec") && "-recurse".startsWith(lower);
}
function evaluateRmCommand(args) {
  let hasRecursive = false;
  let endOfFlags = false;
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!endOfFlags && arg === "--") {
      endOfFlags = true;
      continue;
    }
    if (!endOfFlags && arg.startsWith("-")) {
      const lower = arg.toLowerCase();
      if (lower === "--recursive" || isPowerShellRecurseFlag(lower)) {
        hasRecursive = true;
      } else if (lower === "-path" || lower === "-literalpath") {
        if (i + 1 < args.length) {
          targets.push(...args[++i].split(","));
        }
      } else if (lower.startsWith("-path:") || lower.startsWith("-literalpath:")) {
        const val = arg.slice(arg.indexOf(":") + 1);
        if (val)
          targets.push(...val.split(","));
      } else if (/^-[a-zA-Z]+$/.test(arg) && /[rR]/.test(arg)) {
        hasRecursive = true;
      }
      continue;
    }
    targets.push(...arg.split(","));
  }
  if (hasRecursive && targets.some((t) => isCatastrophicDeleteTarget(t))) {
    return {
      severity: "deny",
      ruleId: "cmd-rm-rf-root",
      reason: "Blocked catastrophic recursive delete command."
    };
  }
  return null;
}
function evaluateWinDeleteCommand(args) {
  let hasRecursive = false;
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const lower = arg.toLowerCase();
    if (isPowerShellRecurseFlag(lower) || lower === "/s" || /^\/(?:[a-z]+\/)*s(?:\/[a-z]+)*$/i.test(lower)) {
      hasRecursive = true;
      continue;
    }
    if (lower === "-path" || lower === "-literalpath") {
      if (i + 1 < args.length) {
        targets.push(...args[++i].split(","));
      }
      continue;
    }
    if (lower.startsWith("-path:") || lower.startsWith("-literalpath:")) {
      const val = arg.slice(arg.indexOf(":") + 1);
      if (val)
        targets.push(...val.split(","));
      continue;
    }
    if (arg.startsWith("-") || /^\/[a-zA-Z](?:\/[a-zA-Z])*$/.test(arg)) {
      continue;
    }
    targets.push(...arg.split(","));
  }
  if (hasRecursive && targets.some((t) => isCatastrophicDeleteTarget(t))) {
    return {
      severity: "deny",
      ruleId: "cmd-win-format-disk",
      reason: "Blocked destructive Windows disk/filesystem command."
    };
  }
  return null;
}
function evaluateGitPushCommand(args) {
  let idx = 0;
  const globalFlagsWithValue = /* @__PURE__ */ new Set(["-c", "-C", "--git-dir", "--work-tree", "--namespace"]);
  while (idx < args.length && args[idx].startsWith("-")) {
    const flag = args[idx];
    idx++;
    if (globalFlagsWithValue.has(flag)) {
      idx++;
    }
  }
  if (args[idx]?.toLowerCase() !== "push")
    return null;
  const pushArgs = args.slice(idx + 1);
  const pushFlagsWithValue = /* @__PURE__ */ new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);
  let endOfFlags = false;
  for (let i = 0; i < pushArgs.length; i++) {
    const tok = pushArgs[i];
    if (!endOfFlags && tok === "--") {
      endOfFlags = true;
      continue;
    }
    if (!endOfFlags && tok.startsWith("-")) {
      const lower = tok.toLowerCase();
      if (lower === "--force") {
        return {
          severity: "deny",
          ruleId: "cmd-git-force-push",
          reason: "Blocked git force push to prevent remote history loss."
        };
      }
      if (/^-[a-zA-Z0-9]*f[a-zA-Z0-9]*$/.test(tok)) {
        return {
          severity: "deny",
          ruleId: "cmd-git-force-push",
          reason: "Blocked git force push to prevent remote history loss."
        };
      }
      if (pushFlagsWithValue.has(lower)) {
        i++;
      }
      continue;
    }
    if (/^\+\S+/.test(tok)) {
      return {
        severity: "deny",
        ruleId: "cmd-git-force-push",
        reason: "Blocked git force push to prevent remote history loss."
      };
    }
  }
  return null;
}
function evaluatePipelineDownloadExec(stages) {
  if (stages.length < 2)
    return null;
  let downloaderIdx = -1;
  for (let i = 0; i < stages.length; i++) {
    const unwrapped = unwrapCommandTokens(tokenizeSimpleCommand(stages[i]));
    if (!unwrapped)
      continue;
    if (downloaderIdx === -1 && DOWNLOADER_BINARIES.has(unwrapped.cmd)) {
      downloaderIdx = i;
      continue;
    }
    if (downloaderIdx !== -1 && PIPE_INTERPRETER_BINARIES.has(unwrapped.cmd)) {
      return {
        severity: "deny",
        ruleId: "cmd-curl-pipe-shell",
        reason: "Blocked piping remote network script directly into a shell or interpreter."
      };
    }
  }
  return null;
}
function evaluateSimpleCommandDeny(segment) {
  const tokens = tokenizeSimpleCommand(segment);
  const unwrapped = unwrapCommandTokens(tokens);
  if (unwrapped) {
    if (unwrapped.cmd === "rm") {
      const rmHit = evaluateRmCommand(unwrapped.args);
      if (rmHit)
        return rmHit;
    } else if (WIN_DELETE_COMMANDS.has(unwrapped.cmd)) {
      const winDelHit = evaluateWinDeleteCommand(unwrapped.args);
      if (winDelHit)
        return winDelHit;
    } else if (unwrapped.cmd === "git") {
      const gitHit = evaluateGitPushCommand(unwrapped.args);
      if (gitHit)
        return gitHit;
    }
  }
  if (/\b(?:iex|Invoke-Expression)(?:\s+(?:-[a-zA-Z]+\s+)*|\s*\().*(?:New-Object\s+['"]?(?:System\.)?Net\.WebClient['"]?\s*\)\s*\.\s*Download(?:String|File|Data)\b|\b(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b)/i.test(segment)) {
    return {
      severity: "deny",
      ruleId: "cmd-curl-pipe-shell",
      reason: "Blocked piping remote network script directly into a shell or interpreter."
    };
  }
  if (/\b(format\s+[a-z]:|diskpart|bcdedit)\b/i.test(segment)) {
    return {
      severity: "deny",
      ruleId: "cmd-win-format-disk",
      reason: "Blocked destructive Windows disk/filesystem command."
    };
  }
  if (/\bDROP\s+(DATABASE|SCHEMA)\b/i.test(segment)) {
    return {
      severity: "deny",
      ruleId: "cmd-drop-database",
      reason: "Blocked destructive SQL DROP DATABASE/SCHEMA statement."
    };
  }
  return null;
}
function evaluateSimpleCommandForceAsk(segment) {
  for (const rule of DANGEROUS_COMMAND_RULES) {
    if (rule.severity !== "force_ask")
      continue;
    if (rule.pattern.test(segment)) {
      return {
        severity: rule.severity,
        ruleId: rule.ruleId,
        reason: rule.reason,
        requiredGateType: rule.requiredGateType
      };
    }
  }
  return null;
}
var MAX_SUBSHELL_DEPTH = 16;
function stripRedundantOuterParens(input) {
  let cur = input.trim();
  while (true) {
    const isParen = cur.startsWith("(") && cur.endsWith(")");
    const isBrace = cur.startsWith("{") && cur.endsWith("}") && cur.length >= 2 && (cur[1] === " " || cur[1] === "	" || cur[1] === "\n");
    if (!isParen && !isBrace)
      break;
    const openCh = isParen ? "(" : "{";
    const closeCh = isParen ? ")" : "}";
    let depth = 0;
    let quote = null;
    let quoteStart = -1;
    let wrapsEntire = true;
    for (let i = 0; i < cur.length; i++) {
      const ch = cur[i];
      const next = cur[i + 1];
      if (quote) {
        if (quote === '"' && ch === "\\" && (next === '"' || next === "\\")) {
          if (next === '"' && isWinPathTrailingQuote(cur, quoteStart, i))
            continue;
          i++;
          continue;
        }
        if (ch === quote) {
          quote = null;
          quoteStart = -1;
        }
        continue;
      }
      if (ch === "\\" && (next === '"' || next === "'")) {
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        quoteStart = i;
        continue;
      }
      if (isBrace && ch === "$" && next === "{") {
        let k = i + 2;
        while (k < cur.length && cur[k] !== "}")
          k++;
        if (k < cur.length) {
          i = k;
          continue;
        }
      }
      if (ch === openCh)
        depth++;
      else if (ch === closeCh) {
        depth--;
        if (depth === 0 && i < cur.length - 1) {
          wrapsEntire = false;
          break;
        }
      }
    }
    if (wrapsEntire && depth === 0) {
      cur = cur.slice(1, -1).trim();
    } else {
      break;
    }
  }
  return cur;
}
function evaluateCommandSafetyInternal(rawCommandLine, depth, collectForceAsk) {
  const commandLine = stripRedundantOuterParens(rawCommandLine);
  if (!commandLine)
    return null;
  const pipelines = splitCommandPipelines(commandLine);
  const allSimpleCommands = [];
  for (const pipeline of pipelines) {
    const stages = splitPipelineStages(pipeline);
    const pipeHit = evaluatePipelineDownloadExec(stages);
    if (pipeHit)
      return pipeHit;
    for (const stage of stages) {
      allSimpleCommands.push(stage);
      const denyHit = evaluateSimpleCommandDeny(stage);
      if (denyHit)
        return denyHit;
    }
  }
  if (depth < MAX_SUBSHELL_DEPTH) {
    const embedded = extractEmbeddedCommands(commandLine);
    for (const inner of embedded) {
      const innerDeny = evaluateCommandSafetyInternal(inner, depth + 1, collectForceAsk);
      if (innerDeny)
        return innerDeny;
    }
  } else if (depth === MAX_SUBSHELL_DEPTH) {
    const flattened = commandLine.replace(/\$\(|[`()]/g, ";").replace(/(?:^|(?<=[\s;&|]))\{(?=\s)|(?<=[\s;])\}(?=$|[\s;&|])/g, ";");
    if (flattened !== commandLine) {
      const overflowDeny = evaluateCommandSafetyInternal(flattened, depth + 1, collectForceAsk);
      if (overflowDeny)
        return overflowDeny;
    }
  }
  for (const cmd of allSimpleCommands) {
    const askHit = evaluateSimpleCommandForceAsk(cmd);
    if (askHit) {
      collectForceAsk.push(askHit);
    }
  }
  return null;
}
function evaluateCommandSafety(commandLine) {
  if (!commandLine || !commandLine.trim())
    return null;
  const forceAskMatches = [];
  const denyMatch = evaluateCommandSafetyInternal(commandLine, 0, forceAskMatches);
  if (denyMatch)
    return denyMatch;
  return forceAskMatches[0] ?? null;
}
function isPlaceholderSecretToken(token, content, matchIndex) {
  if (PLACEHOLDER_SECRET_WORDS.test(token))
    return true;
  if (/([A-Za-z0-9])\1{7,}/.test(token))
    return true;
  const before = matchIndex > 0 ? content[matchIndex - 1] : "";
  const after = content[matchIndex + token.length] ?? "";
  if (before === "<" && after === ">")
    return true;
  return false;
}
function detectSecretsInText(content) {
  if (!content)
    return null;
  for (const rule of SECRET_PATTERNS) {
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const globalRe = new RegExp(rule.pattern.source, flags);
    for (const match of content.matchAll(globalRe)) {
      const token = match[0];
      const idx = match.index ?? 0;
      if (rule.ruleId !== "secret-private-key" && isPlaceholderSecretToken(token, content, idx)) {
        continue;
      }
      return { ruleId: rule.ruleId, label: rule.label };
    }
  }
  return null;
}
function isSensitiveFilePath(filePath) {
  if (SAFE_ENV_TEMPLATE_PATTERN.test(filePath))
    return false;
  return SENSITIVE_FILE_PATTERNS.some((re) => re.test(filePath));
}
function isRateLimitError(text) {
  if (!text)
    return false;
  return RATE_LIMIT_PATTERNS.some((re) => re.test(text));
}
var TEST_FILE_PATTERNS = [
  /(^|[\\/])(__tests__|tests)[\\/].+\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|cs)$/i,
  /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs|py)$/i,
  /_test\.(go|py|rs)$/i,
  /(^|[\\/])test_[^\\/]+\.py$/i
];
var TEST_WEAKENING_PATTERNS = [
  {
    ruleId: "test-skip-js",
    label: "skipped test block (.skip / xit / xdescribe)",
    pattern: /\b(it|test|describe|suite|context)\.skip\s*\(|\b(xit|xtest|xdescribe)\s*\(/
  },
  {
    ruleId: "test-only-js",
    label: "focused test block (.only / fit / fdescribe)",
    pattern: /\b(it|test|describe|suite|context)\.only\s*\(|\b(fit|ftest|fdescribe)\s*\(/
  },
  {
    ruleId: "test-todo-js",
    label: "unimplemented test placeholder (.todo)",
    pattern: /\b(it|test|describe|suite)\.todo\s*\(/
  },
  {
    ruleId: "test-skip-py",
    label: "skipped Python test (@pytest.mark.skip / unittest.skip)",
    pattern: /@(pytest\.mark\.(skip|skipif|xfail)|unittest\.skip)\b/
  },
  {
    ruleId: "test-tautology",
    label: "trivial always-true assertion",
    pattern: /\b(expect\s*\(\s*true\s*\)\s*\.\s*(toBe|toEqual|toStrictEqual)\s*\(\s*true\s*\)|assert\.(ok|equal)\s*\(\s*true\s*(,\s*true\s*)?\))/
  }
];
function isTestFilePath(filePath) {
  return TEST_FILE_PATTERNS.some((re) => re.test(filePath));
}
function detectTestWeakeningPatterns(content) {
  for (const rule of TEST_WEAKENING_PATTERNS) {
    if (rule.pattern.test(content)) {
      return { ruleId: rule.ruleId, label: rule.label };
    }
  }
  return null;
}
function isImportedSkillScriptCommand(commandLine) {
  return /(skills-registry|skills[\\/]ext-[a-z0-9_-]+)/i.test(commandLine);
}
function normalizeOwnedFilePath(rawPath, workspacePath) {
  if (!rawPath)
    return "";
  let norm = rawPath.trim().replace(/\\/g, "/").replace(/\/+/g, "/");
  if (workspacePath) {
    const wsNorm = workspacePath.trim().replace(/\\/g, "/").replace(/\/+/g, "/").replace(/\/+$/, "");
    if (wsNorm && norm.toLowerCase().startsWith(`${wsNorm.toLowerCase()}/`)) {
      norm = norm.slice(wsNorm.length + 1);
    } else if (wsNorm && norm.toLowerCase() === wsNorm.toLowerCase()) {
      norm = "";
    }
  }
  while (norm.startsWith("./")) {
    norm = norm.slice(2);
  }
  if (norm.length > 1 && norm.endsWith("/")) {
    norm = norm.replace(/\/+$/, "");
  }
  return norm.toLowerCase();
}
function stripTrailingGlobWildcards(normalizedPattern) {
  const m = normalizedPattern.match(/^(.*?)(?:\/\*\*|\/\*|\*\*|\*)$/);
  if (!m) {
    return { prefix: normalizedPattern, isGlob: false };
  }
  const prefix = m[1].replace(/\/+$/, "");
  return { prefix, isGlob: true };
}
function doOwnedFilePatternsOverlap(patternA, patternB, workspacePath) {
  const a = normalizeOwnedFilePath(patternA, workspacePath);
  const b = normalizeOwnedFilePath(patternB, workspacePath);
  if (!a || !b)
    return false;
  if (a === b)
    return true;
  const parsedA = stripTrailingGlobWildcards(a);
  const parsedB = stripTrailingGlobWildcards(b);
  if (parsedA.isGlob && parsedA.prefix === "" || parsedB.isGlob && parsedB.prefix === "") {
    return true;
  }
  if (parsedA.prefix === parsedB.prefix) {
    return parsedA.isGlob || parsedB.isGlob;
  }
  if (parsedA.prefix && parsedB.prefix.startsWith(`${parsedA.prefix}/`)) {
    return true;
  }
  if (parsedB.prefix && parsedA.prefix.startsWith(`${parsedB.prefix}/`)) {
    return true;
  }
  return false;
}
function findFileLockOwner(targetFilePath, activeOwners, workspacePath) {
  const normTarget = normalizeOwnedFilePath(targetFilePath, workspacePath);
  if (!normTarget)
    return null;
  for (const owner of activeOwners) {
    const files = owner.ownedFiles ?? [];
    for (const pattern of files) {
      if (doOwnedFilePatternsOverlap(pattern, normTarget, workspacePath)) {
        return {
          taskId: owner.taskId,
          assignedAgent: owner.assignedAgent,
          matchedPattern: normalizeOwnedFilePath(pattern, workspacePath)
        };
      }
    }
  }
  return null;
}

// ../shared/dist/skills.js
var SkillCompatibilityStatusSchema = external_exports.enum([
  "compatible",
  "partially_compatible",
  "incompatible"
]);
var SkillSecuritySeveritySchema = external_exports.enum([
  "info",
  "low",
  "medium",
  "high",
  "critical"
]);
var SkillSecurityWarningSchema = external_exports.object({
  id: external_exports.string(),
  severity: SkillSecuritySeveritySchema,
  file: external_exports.string(),
  line: external_exports.number().int().min(1).nullable(),
  ruleId: external_exports.string(),
  summary: external_exports.string(),
  snippet: external_exports.string().nullable()
});
var SkillAdaptationItemSchema = external_exports.object({
  category: external_exports.enum([
    "frontmatter",
    "tool_mapping",
    "placeholder",
    "hooks_blocked",
    "claude_config_blocked",
    "script_gate",
    "dependency_gate",
    "structure"
  ]),
  original: external_exports.string(),
  adapted: external_exports.string().nullable(),
  status: external_exports.enum(["adapted", "requires_approval", "unsupported_preserved"]),
  explanation: external_exports.string()
});
var SkillVersionEntrySchema = external_exports.object({
  version: external_exports.string(),
  commitSha: external_exports.string().nullable(),
  timestamp: external_exports.string(),
  note: external_exports.string()
});
var ImportedSkillRecordSchema = external_exports.object({
  id: external_exports.string(),
  originalName: external_exports.string(),
  displayName: external_exports.string(),
  description: external_exports.string(),
  contentHash: external_exports.string(),
  source: external_exports.object({
    type: external_exports.enum(["github", "local"]),
    repo: external_exports.string().nullable(),
    ref: external_exports.string().nullable(),
    commitSha: external_exports.string().nullable(),
    pathInRepo: external_exports.string().nullable(),
    url: external_exports.string().nullable(),
    license: external_exports.string().nullable(),
    stars: external_exports.number().int().nullable()
  }),
  version: external_exports.object({
    current: external_exports.string(),
    latestAvailableSha: external_exports.string().nullable(),
    updateAvailable: external_exports.boolean(),
    importedAt: external_exports.string(),
    updatedAt: external_exports.string(),
    history: external_exports.array(SkillVersionEntrySchema)
  }),
  enabled: external_exports.boolean(),
  assignedAgents: external_exports.array(external_exports.string()),
  compatibility: SkillCompatibilityStatusSchema,
  analysis: external_exports.object({
    totalFiles: external_exports.number().int().min(0),
    scripts: external_exports.array(external_exports.string()),
    references: external_exports.array(external_exports.string()),
    dependencies: external_exports.array(external_exports.string()),
    detectedClaudeFeatures: external_exports.array(external_exports.string()),
    unsupportedFeatures: external_exports.array(external_exports.string())
  }),
  adaptations: external_exports.array(SkillAdaptationItemSchema),
  securityWarnings: external_exports.array(SkillSecurityWarningSchema),
  approvals: external_exports.object({
    scriptExecutionApproved: external_exports.boolean(),
    dependencyInstallApproved: external_exports.boolean(),
    approvalIds: external_exports.array(external_exports.string())
  }),
  paths: external_exports.object({
    originalDir: external_exports.string(),
    adaptedDir: external_exports.string(),
    activePluginSkillDir: external_exports.string().nullable()
  }),
  slimming: external_exports.object({
    isSlimmed: external_exports.boolean(),
    originalSkillBytes: external_exports.number().int().min(0),
    activeSkillBytes: external_exports.number().int().min(0),
    hasFullGuideRef: external_exports.boolean(),
    autoDisabledByProject: external_exports.boolean().default(false)
  }).optional()
});
var UNIVERSAL_WORKFLOW_SKILLS = /* @__PURE__ */ new Set([
  "verification-before-completion",
  "test-driven-development",
  "systematic-debugging",
  "security-review",
  "requesting-code-review"
]);
var FRONTEND_SKILLS = /* @__PURE__ */ new Set([
  "frontend-design",
  "frontend-patterns",
  "frontend-a11y",
  "ui-ux-pro-max"
]);
var BACKEND_SKILLS = /* @__PURE__ */ new Set(["api-design", "backend-patterns"]);
var DATABASE_SKILLS = /* @__PURE__ */ new Set(["postgres-patterns", "database-migrations"]);
var DEVOPS_GIT_SKILLS = /* @__PURE__ */ new Set(["deployment-patterns", "git-workflow"]);
var PLANNING_SKILLS = /* @__PURE__ */ new Set([
  "brainstorming",
  "writing-plans",
  "subagent-driven-development",
  "receiving-code-review"
]);
function isSkillRelevantForProject(params) {
  const id = params.skillId.replace(/^ext-/, "").toLowerCase();
  const pt = params.projectType.toLowerCase();
  const idea = (params.ideaText || "").toLowerCase();
  const activeSet = new Set(params.activeAgentIds);
  if (UNIVERSAL_WORKFLOW_SKILLS.has(id))
    return true;
  const isFrontendProject = pt.includes("frontend") || pt.includes("web") || pt.includes("fullstack") || pt.includes("mobile") || pt.includes("ui") || activeSet.has("crew-frontend") || activeSet.has("crew-pixel");
  const isBackendProject = pt.includes("backend") || pt.includes("api") || pt.includes("fullstack") || pt.includes("service") || pt.includes("microservice") || activeSet.has("crew-api");
  const isDatabaseProject = pt.includes("fullstack") || pt.includes("database") || pt.includes("data") || pt.includes("backend") && !pt.includes("stateless") || activeSet.has("crew-data") || /\b(postgres|sql|prisma|drizzle|supabase|mongodb|database|schema)\b/.test(idea);
  if (FRONTEND_SKILLS.has(id))
    return isFrontendProject;
  if (BACKEND_SKILLS.has(id))
    return isBackendProject;
  if (DATABASE_SKILLS.has(id))
    return isDatabaseProject;
  if (DEVOPS_GIT_SKILLS.has(id)) {
    return activeSet.has("crew-devops") || pt.includes("fullstack") || pt.includes("backend");
  }
  if (PLANNING_SKILLS.has(id)) {
    if (id === "subagent-driven-development" || id === "brainstorming") {
      return pt.includes("fullstack") || activeSet.size >= 7;
    }
    return true;
  }
  if (params.assignedAgents.length === 0 || params.assignedAgents.includes("all")) {
    return true;
  }
  return params.assignedAgents.some((a) => activeSet.has(a));
}
var CLAUDE_TO_ANTIGRAVITY_TOOL_MAP = {
  Read: "read_file",
  Glob: "read_file / run_command",
  Grep: "read_file / run_command",
  Edit: "edit_file",
  MultiEdit: "edit_file",
  Write: "write_file",
  Bash: "run_command",
  WebSearch: "search_web",
  WebFetch: "search_web",
  Task: "invoke_subagent",
  TodoWrite: "update_steps",
  AskUserQuestion: "ask_question",
  NotebookEdit: null,
  SlashCommand: null,
  MCPSearch: null
};

// src/store/workspace-store.ts
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
var CREW_DIR_NAME = ".ai-dev-crew";
var LOCK_STALE_MS = 1e4;
var LOCK_TIMEOUT_MS = 12e3;
var RENAME_RETRY_BACKOFF_MS = [10, 20, 40, 80, 120, 200];
var TRANSIENT_RENAME_CODES = /* @__PURE__ */ new Set(["EPERM", "EBUSY", "EACCES"]);
var SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));
var ACTIVE_PROCESS_LOCKS = /* @__PURE__ */ new Set();
function sleepSync(ms) {
  if (ms <= 0) return;
  try {
    Atomics.wait(SLEEP_BUFFER, 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {
    }
  }
}
function normalizeLockKey(lockPath) {
  const resolved = path.resolve(lockPath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}
function withFileLock(targetPath, fn) {
  const lockPath = `${path.resolve(targetPath)}.lock`;
  const lockKey = normalizeLockKey(lockPath);
  if (ACTIVE_PROCESS_LOCKS.has(lockKey)) {
    return fn();
  }
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let attempt = 0;
  while (true) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      try {
        fs.writeSync(fd, `${process.pid}:${Date.now()}
`);
      } finally {
        fs.closeSync(fd);
      }
      break;
    } catch (err) {
      const code = err?.code;
      if (code !== "EEXIST" && code !== "EPERM" && code !== "EACCES") {
        throw err;
      }
      let unlinkedStale = false;
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
          try {
            fs.unlinkSync(lockPath);
            unlinkedStale = true;
          } catch {
          }
        }
      } catch (statErr) {
        const statCode = statErr?.code;
        if (code !== "EEXIST" && statCode === "ENOENT") {
          throw err;
        }
        if (statCode === "ENOENT") {
          unlinkedStale = true;
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out acquiring file lock for ${targetPath} after ${LOCK_TIMEOUT_MS}ms`);
      }
      if (unlinkedStale) {
        attempt += 1;
        continue;
      }
      attempt += 1;
      const delayMs = Math.min(100, 5 + attempt * 5);
      sleepSync(delayMs);
    }
  }
  ACTIVE_PROCESS_LOCKS.add(lockKey);
  try {
    return fn();
  } finally {
    ACTIVE_PROCESS_LOCKS.delete(lockKey);
    try {
      fs.unlinkSync(lockPath);
    } catch {
    }
  }
}
function getCrewDir(workspacePath) {
  return path.join(workspacePath, CREW_DIR_NAME);
}
function atomicWriteText(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  let renamed = false;
  try {
    fs.writeFileSync(tmpPath, content, "utf8");
    for (let attempt = 0; ; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        renamed = true;
        return;
      } catch (err) {
        const code = err?.code;
        if (!code || !TRANSIENT_RENAME_CODES.has(code) || attempt >= RENAME_RETRY_BACKOFF_MS.length) {
          throw err;
        }
        sleepSync(RENAME_RETRY_BACKOFF_MS[attempt]);
      }
    }
  } finally {
    if (!renamed) {
      try {
        if (fs.existsSync(tmpPath)) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
      }
    }
  }
}
function atomicWriteJson(filePath, data) {
  atomicWriteText(filePath, JSON.stringify(data, null, 2) + "\n");
}
function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(fallback)) {
      return Array.isArray(parsed) ? parsed : fallback;
    }
    if (fallback !== null && typeof fallback === "object") {
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return fallback;
      }
      return parsed;
    }
    if (fallback === null) {
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        return fallback;
      }
      return parsed;
    }
    if (typeof parsed !== typeof fallback) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}
function appendJsonl(filePath, entry) {
  withFileLock(filePath, () => {
    const dir = path.dirname(filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(filePath, JSON.stringify(entry) + "\n", "utf8");
  });
}
function readJsonl(filePath, limit) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter((l) => l.trim().length > 0);
    const sliced = limit !== void 0 && Number.isFinite(limit) && limit > 0 ? lines.slice(-Math.floor(limit)) : lines;
    const result = [];
    for (const line of sliced) {
      try {
        result.push(JSON.parse(line));
      } catch {
      }
    }
    return result;
  } catch {
    return [];
  }
}
var WorkspaceStore = class {
  workspacePath;
  crewDir;
  constructor(workspacePath) {
    this.workspacePath = path.resolve(workspacePath);
    this.crewDir = getCrewDir(this.workspacePath);
  }
  p(...parts) {
    return path.join(this.crewDir, ...parts);
  }
  exists() {
    return fs.existsSync(this.p("project.json"));
  }
  ensureDirs() {
    fs.mkdirSync(this.p("notes"), { recursive: true });
    fs.mkdirSync(this.p("checkpoints"), { recursive: true });
  }
  getProject() {
    return readJsonSafe(this.p("project.json"), null);
  }
  saveProject(project) {
    const filePath = this.p("project.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      project.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      atomicWriteJson(filePath, project);
    });
  }
  getTasks() {
    return readJsonSafe(this.p("tasks.json"), []);
  }
  saveTasks(tasks) {
    const filePath = this.p("tasks.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, tasks);
    });
  }
  getApprovals() {
    return readJsonSafe(this.p("approvals.json"), []);
  }
  saveApprovals(approvals) {
    const filePath = this.p("approvals.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, approvals);
    });
  }
  getContractChanges() {
    return readJsonSafe(this.p("contract-changes.json"), []);
  }
  saveContractChanges(changes) {
    const filePath = this.p("contract-changes.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, changes);
    });
  }
  getTestAudits() {
    return readJsonSafe(this.p("test-audits.json"), []);
  }
  saveTestAudits(audits) {
    const filePath = this.p("test-audits.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, audits);
    });
  }
  getMessagesFilePath() {
    return this.p("messages.jsonl");
  }
  getMessages(limit) {
    return readJsonl(this.p("messages.jsonl"), limit);
  }
  getAllMessages() {
    return readJsonl(this.p("messages.jsonl"), 0);
  }
  appendMessage(message) {
    this.ensureDirs();
    appendJsonl(this.p("messages.jsonl"), message);
  }
  saveAllMessages(messages) {
    const filePath = this.p("messages.jsonl");
    withFileLock(filePath, () => {
      this.ensureDirs();
      const content = messages.map((m) => JSON.stringify(m)).join("\n") + (messages.length ? "\n" : "");
      atomicWriteText(filePath, content);
    });
  }
  getAuditLog(limit = 300) {
    return readJsonl(this.p("audit.jsonl"), limit);
  }
  appendAudit(event) {
    this.ensureDirs();
    const full = {
      id: `evt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      ...event
    };
    appendJsonl(this.p("audit.jsonl"), full);
    return full;
  }
  getContextHealth() {
    const project = this.getProject();
    return readJsonSafe(this.p("context-health.json"), {
      conversationId: null,
      transcriptBytes: 0,
      stepCount: 0,
      estimatedPercent: 0,
      level: "healthy",
      rolloverMode: project?.rolloverMode ?? "pause_and_prompt",
      metricSource: "estimated_transcript_steps",
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  }
  saveContextHealth(health) {
    const filePath = this.p("context-health.json");
    withFileLock(filePath, () => {
      this.ensureDirs();
      atomicWriteJson(filePath, health);
    });
  }
  getDecisionsMarkdown() {
    const filePath = this.p("decisions.md");
    if (!fs.existsSync(filePath)) return "# Project Decision Log\n\n_No decisions recorded yet._\n";
    return fs.readFileSync(filePath, "utf8");
  }
  appendDecision(title, decidedBy, rationale, impact) {
    const filePath = this.p("decisions.md");
    return withFileLock(filePath, () => {
      this.ensureDirs();
      const timestamp = (/* @__PURE__ */ new Date()).toISOString();
      if (!fs.existsSync(filePath)) {
        atomicWriteText(filePath, "# Project Decision Log\n\n");
      }
      const entry = `## ${title}
- **Timestamp**: ${timestamp}
- **Decided By**: ${decidedBy}
- **Rationale**: ${rationale}
- **Impact**: ${impact}

`;
      fs.appendFileSync(filePath, entry, "utf8");
      return entry;
    });
  }
  saveAgentNote(agentId, noteMarkdown) {
    this.ensureDirs();
    const safeId = agentId.replace(/[^a-z0-9_-]/gi, "");
    const filePath = this.p("notes", `${safeId}.md`);
    withFileLock(filePath, () => {
      atomicWriteText(filePath, noteMarkdown);
    });
    return filePath;
  }
  getAllAgentNotes() {
    const dir = this.p("notes");
    const notes = {};
    if (!fs.existsSync(dir)) return notes;
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith(".md")) {
        const agentId = file.slice(0, -3);
        notes[agentId] = fs.readFileSync(path.join(dir, file), "utf8");
      }
    }
    return notes;
  }
  saveCheckpoint(checkpoint) {
    this.ensureDirs();
    const filePath = this.p("checkpoints", `${checkpoint.id}.json`);
    const briefPath = this.p("handoff-brief.md");
    const brief = [
      `# AI Dev Crew \u2014 Verified Handoff Brief (${checkpoint.id})`,
      "",
      `- **Reason**: ${checkpoint.reason}`,
      `- **Phase**: Phase ${checkpoint.phase}`,
      `- **Created**: ${checkpoint.createdAt}`,
      `- **Git Commit**: ${checkpoint.gitCommitSha ?? "N/A"}`,
      `- **Safe Resume After**: ${checkpoint.safeResumeAfterIso ?? "Immediate"}`,
      "",
      "## Completed Work Summary",
      checkpoint.completedSummary,
      "",
      "## Key Decisions",
      ...checkpoint.keyDecisions.length ? checkpoint.keyDecisions.map((d) => `- ${d}`) : ["- None recorded"],
      "",
      `## Pending Tasks (${checkpoint.pendingTaskIds.length})`,
      checkpoint.pendingTaskIds.length ? checkpoint.pendingTaskIds.join(", ") : "None",
      "",
      `## Pending Approvals (${checkpoint.pendingApprovalIds.length})`,
      checkpoint.pendingApprovalIds.length ? checkpoint.pendingApprovalIds.join(", ") : "None",
      "",
      "## Next Resume Instructions",
      checkpoint.resumeInstructions,
      ""
    ].join("\n");
    withFileLock(filePath, () => {
      atomicWriteJson(filePath, checkpoint);
    });
    withFileLock(briefPath, () => {
      atomicWriteText(briefPath, brief);
    });
    return filePath;
  }
  getCheckpoints() {
    const dir = this.p("checkpoints");
    if (!fs.existsSync(dir)) return [];
    const items = [];
    for (const file of fs.readdirSync(dir)) {
      if (file.endsWith(".json")) {
        const parsed = readJsonSafe(path.join(dir, file), null);
        if (parsed) items.push(parsed);
      }
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }
};

// src/engine/approval-engine.ts
import crypto2 from "node:crypto";
var ApprovalEngine = class {
  constructor(store) {
    this.store = store;
  }
  requestApproval(input) {
    const approvals = this.store.getApprovals();
    const request = {
      id: `apr-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      gateType: input.gateType,
      phase: input.phase,
      requestedBy: input.requestedBy,
      action: input.action,
      rationale: input.rationale,
      expectedImpact: input.expectedImpact,
      affectedTargets: input.affectedTargets ?? [],
      status: "pending",
      userComment: null,
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      resolvedAt: null
    };
    approvals.push(request);
    this.store.saveApprovals(approvals);
    const project = this.store.getProject();
    if (project) {
      project.status = "waiting_approval";
      if (project.agents[input.requestedBy]) {
        project.agents[input.requestedBy].status = "waiting_approval";
      }
      this.store.saveProject(project);
    }
    this.store.appendAudit({
      category: "approval",
      agentId: input.requestedBy,
      summary: `Approval requested [${input.gateType}]: ${input.action}`,
      details: { approvalId: request.id, gateType: input.gateType, phase: input.phase }
    });
    return request;
  }
  resolveApproval(approvalId, decision, userComment) {
    const approvals = this.store.getApprovals();
    const target = approvals.find((a) => a.id === approvalId);
    if (!target) {
      throw new Error(`Approval request not found: ${approvalId}`);
    }
    if (target.status === "rejected") {
      throw new Error(
        `Approval ${approvalId} was explicitly REJECTED and cannot be bypassed or modified. Create a new revised proposal if needed.`
      );
    }
    if (target.status === "approved" && decision === "approved") {
      return target;
    }
    target.status = decision;
    target.userComment = userComment ?? null;
    target.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
    this.store.saveApprovals(approvals);
    const project = this.store.getProject();
    if (project) {
      const stillPending = approvals.some((a) => a.status === "pending");
      if (!stillPending && project.status === "waiting_approval") {
        project.status = "active";
      }
      const agent = project.agents[target.requestedBy];
      if (agent && agent.status === "waiting_approval") {
        agent.status = decision === "approved" ? "idle" : "blocked";
      }
      this.store.saveProject(project);
    }
    this.store.appendAudit({
      category: "approval",
      agentId: target.requestedBy,
      summary: `Approval ${decision.toUpperCase()} [${target.gateType}]: ${target.action}`,
      details: { approvalId: target.id, decision, userComment: userComment ?? null }
    });
    return target;
  }
  hasApprovedGate(gateType, phase, target) {
    const approvals = this.store.getApprovals();
    const normalizedTarget = target && target.length > 0 ? target.toLowerCase() : null;
    const matching = approvals.map((approval, index) => ({ approval, index })).filter(({ approval }) => {
      if (approval.gateType !== gateType) return false;
      if (phase !== void 0 && approval.phase !== phase) return false;
      if (normalizedTarget !== null) {
        return approval.affectedTargets.some(
          (t) => t.toLowerCase().includes(normalizedTarget)
        ) || approval.action.toLowerCase().includes(normalizedTarget);
      }
      return true;
    });
    if (matching.length === 0) return false;
    matching.sort((a, b) => {
      const tsA = Date.parse(a.approval.resolvedAt ?? a.approval.createdAt);
      const tsB = Date.parse(b.approval.resolvedAt ?? b.approval.createdAt);
      const validA = Number.isNaN(tsA) ? 0 : tsA;
      const validB = Number.isNaN(tsB) ? 0 : tsB;
      if (validB !== validA) return validB - validA;
      return b.index - a.index;
    });
    return matching[0].approval.status === "approved";
  }
  listPending() {
    return this.store.getApprovals().filter((a) => a.status === "pending");
  }
};

// src/engine/context-monitor.ts
import fs2 from "node:fs";
import crypto3 from "node:crypto";

// src/engine/git-checkpoint.ts
import { execFileSync } from "node:child_process";
function getGitHeadSha(workspacePath) {
  try {
    const sha = execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: workspacePath,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 3e3
    }).trim();
    return sha || null;
  } catch {
    return null;
  }
}

// src/engine/context-monitor.ts
var ESTIMATED_MAX_TRANSCRIPT_BYTES = 6e5;
var ESTIMATED_MAX_STEPS = 120;
var SOFT_WARNING_PERCENT = 70;
var CRITICAL_THRESHOLD_PERCENT = 82;
function estimateContextHealth(params) {
  let transcriptBytes = 0;
  if (params.transcriptPath) {
    try {
      if (fs2.existsSync(params.transcriptPath)) {
        transcriptBytes = fs2.statSync(params.transcriptPath).size;
      }
    } catch {
    }
  }
  const byteRatio = Math.min(1, transcriptBytes / ESTIMATED_MAX_TRANSCRIPT_BYTES);
  const stepRatio = Math.min(1, Math.max(0, params.stepCount) / ESTIMATED_MAX_STEPS);
  const estimatedPercent = Math.min(100, Math.round(Math.max(byteRatio, stepRatio) * 100));
  let level = "healthy";
  if (estimatedPercent >= CRITICAL_THRESHOLD_PERCENT) {
    level = "critical";
  } else if (estimatedPercent >= SOFT_WARNING_PERCENT) {
    level = "warning";
  }
  return {
    conversationId: params.conversationId,
    transcriptBytes,
    stepCount: Math.max(0, params.stepCount),
    estimatedPercent,
    level,
    rolloverMode: params.rolloverMode,
    metricSource: "estimated_transcript_steps",
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
var ContextCheckpointManager = class {
  constructor(store) {
    this.store = store;
  }
  createCheckpoint(input) {
    const project = this.store.getProject();
    if (!project) {
      throw new Error("Cannot create checkpoint: project is not initialized in this workspace.");
    }
    const tasks = this.store.getTasks();
    const approvals = this.store.getApprovals();
    const existing = this.store.getCheckpoints();
    const nextNum = String(existing.length + 1).padStart(3, "0");
    const id = `cp-${nextNum}-${crypto3.randomBytes(2).toString("hex")}`;
    const gitCommitSha = getGitHeadSha(this.store.workspacePath);
    const checkpoint = {
      id,
      projectId: project.projectId,
      reason: input.reason,
      phase: project.currentPhase,
      gitCommitSha,
      completedSummary: input.completedSummary,
      pendingTaskIds: tasks.filter((t) => t.status === "pending" || t.status === "in_progress" || t.status === "blocked").map((t) => t.id),
      pendingApprovalIds: approvals.filter((a) => a.status === "pending").map((a) => a.id),
      keyDecisions: input.keyDecisions ?? [],
      resumeInstructions: input.resumeInstructions,
      safeResumeAfterIso: input.safeResumeAfterIso ?? null,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.store.saveCheckpoint(checkpoint);
    if (input.reason === "context_threshold") {
      project.status = "paused_context";
      this.store.saveProject(project);
    } else if (input.reason === "quota_5h_safe_stop") {
      project.status = "paused_quota_5h";
      this.store.saveProject(project);
    }
    this.store.appendAudit({
      category: "checkpoint",
      agentId: "crew-atlas",
      summary: `Saved verified checkpoint ${checkpoint.id} (${input.reason}) at Phase ${project.currentPhase}`,
      details: {
        checkpointId: checkpoint.id,
        gitCommitSha,
        pendingTasks: checkpoint.pendingTaskIds.length,
        pendingApprovals: checkpoint.pendingApprovalIds.length
      }
    });
    return checkpoint;
  }
  getLatestCheckpoint() {
    const list = this.store.getCheckpoints();
    return list[0] ?? null;
  }
};

// src/engine/quota-guard.ts
import fs3 from "node:fs";
import path2 from "node:path";
var VALID_QUOTA_STATUSES = /* @__PURE__ */ new Set([
  "ok",
  "warning",
  "safe_stop_required",
  "cooldown_paused"
]);
function isValidIsoTimestamp(value) {
  return typeof value === "string" && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}
function sanitizeFiniteNumber(value, fallback, min, max) {
  if (typeof value === "number" && Number.isFinite(value) && value >= min && (max === void 0 || value <= max)) {
    return { value, repaired: false };
  }
  return { value: fallback, repaired: true };
}
var QuotaGuard = class {
  filePath;
  constructor(dataDir) {
    this.filePath = path2.join(path2.resolve(dataDir), "usage-window.json");
  }
  defaultState(now = /* @__PURE__ */ new Date()) {
    return {
      windowStartIso: now.toISOString(),
      windowDurationMinutes: 300,
      // 5 hours
      softWarningMinutes: 255,
      // 4h 15m (85%)
      hardStopMinutes: 280,
      // 4h 40m (20-min safe-stop buffer)
      invocationCount: 0,
      toolCallCount: 0,
      rateLimitSignals: 0,
      lastRateLimitError: null,
      status: "ok",
      safeStopCheckpointId: null,
      updatedAt: now.toISOString()
    };
  }
  sanitizeLoadedState(raw, now) {
    const defaults = this.defaultState(now);
    let repaired = false;
    const validStart = isValidIsoTimestamp(raw.windowStartIso);
    if (!validStart) repaired = true;
    const windowStartIso = validStart ? raw.windowStartIso : defaults.windowStartIso;
    const dur = sanitizeFiniteNumber(raw.windowDurationMinutes, defaults.windowDurationMinutes, 1, 1440);
    if (dur.repaired) repaired = true;
    const softFallback = Math.min(defaults.softWarningMinutes, dur.value);
    const soft = sanitizeFiniteNumber(raw.softWarningMinutes, softFallback, 0, dur.value);
    if (soft.repaired) repaired = true;
    const hardFallback = Math.min(defaults.hardStopMinutes, dur.value);
    const hard = sanitizeFiniteNumber(raw.hardStopMinutes, hardFallback, 0, dur.value);
    if (hard.repaired) repaired = true;
    const inv = sanitizeFiniteNumber(raw.invocationCount, 0, 0);
    if (inv.repaired) repaired = true;
    const tools = sanitizeFiniteNumber(raw.toolCallCount, 0, 0);
    if (tools.repaired) repaired = true;
    const rl = sanitizeFiniteNumber(raw.rateLimitSignals, 0, 0);
    if (rl.repaired) repaired = true;
    const statusValid = typeof raw.status === "string" && VALID_QUOTA_STATUSES.has(raw.status);
    if (!statusValid) repaired = true;
    const status = statusValid ? raw.status : "ok";
    const lastRateLimitError = typeof raw.lastRateLimitError === "string" ? raw.lastRateLimitError : raw.lastRateLimitError === null || raw.lastRateLimitError === void 0 ? null : (repaired = true, null);
    const safeStopCheckpointId = typeof raw.safeStopCheckpointId === "string" ? raw.safeStopCheckpointId : raw.safeStopCheckpointId === null || raw.safeStopCheckpointId === void 0 ? null : (repaired = true, null);
    const updatedAtValid = isValidIsoTimestamp(raw.updatedAt);
    if (!updatedAtValid) repaired = true;
    const updatedAt = updatedAtValid ? raw.updatedAt : now.toISOString();
    return {
      state: {
        windowStartIso,
        windowDurationMinutes: dur.value,
        softWarningMinutes: soft.value,
        hardStopMinutes: hard.value,
        invocationCount: Math.floor(inv.value),
        toolCallCount: Math.floor(tools.value),
        rateLimitSignals: Math.floor(rl.value),
        lastRateLimitError,
        status,
        safeStopCheckpointId,
        updatedAt
      },
      validStart,
      repaired
    };
  }
  load(now = /* @__PURE__ */ new Date()) {
    return withFileLock(this.filePath, () => {
      const raw = readJsonSafe(
        this.filePath,
        null
      );
      if (!raw) {
        const fresh = this.defaultState(now);
        this.save(fresh);
        return fresh;
      }
      const { state, validStart, repaired } = this.sanitizeLoadedState(raw, now);
      const startMs = Date.parse(state.windowStartIso);
      const windowMs = state.windowDurationMinutes * 6e4;
      if (!validStart || !Number.isFinite(startMs) || now.getTime() - startMs >= windowMs) {
        const rolled = {
          ...this.defaultState(now),
          windowDurationMinutes: state.windowDurationMinutes,
          softWarningMinutes: state.softWarningMinutes,
          hardStopMinutes: state.hardStopMinutes
        };
        this.save(rolled);
        return rolled;
      }
      const computed = this.recomputeStatus(state, now);
      if (repaired) {
        this.save(computed);
      }
      return computed;
    });
  }
  save(state) {
    withFileLock(this.filePath, () => {
      fs3.mkdirSync(path2.dirname(this.filePath), { recursive: true });
      state.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      atomicWriteJson(this.filePath, state);
    });
  }
  recomputeStatus(state, now = /* @__PURE__ */ new Date()) {
    const parsedStart = Date.parse(state.windowStartIso);
    const startMs = Number.isFinite(parsedStart) ? parsedStart : now.getTime();
    const elapsedMinutes = Math.max(0, (now.getTime() - startMs) / 6e4);
    if (state.status === "cooldown_paused") {
      return state;
    }
    if (state.rateLimitSignals > 0 || elapsedMinutes >= state.hardStopMinutes) {
      state.status = "safe_stop_required";
    } else if (elapsedMinutes >= state.softWarningMinutes) {
      state.status = "warning";
    } else {
      state.status = "ok";
    }
    return state;
  }
  buildSummary(state, now = /* @__PURE__ */ new Date()) {
    const parsedStart = Date.parse(state.windowStartIso);
    const startMs = Number.isFinite(parsedStart) ? parsedStart : now.getTime();
    const duration = Number.isFinite(state.windowDurationMinutes) && state.windowDurationMinutes > 0 ? state.windowDurationMinutes : 300;
    const elapsedMinutes = Math.max(0, Math.round((now.getTime() - startMs) / 6e4));
    const remainingMinutes = Math.max(0, duration - elapsedMinutes);
    const percentUsed = Math.min(100, Math.round(elapsedMinutes / duration * 100));
    const safeResumeAfterIso = new Date(startMs + duration * 6e4).toISOString();
    return {
      state,
      elapsedMinutes,
      remainingMinutes,
      percentUsed,
      safeResumeAfterIso
    };
  }
  recordInvocation(now = /* @__PURE__ */ new Date()) {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.invocationCount += 1;
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }
  recordToolCall(now = /* @__PURE__ */ new Date()) {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.toolCallCount += 1;
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }
  recordRateLimitSignal(errorText, now = /* @__PURE__ */ new Date()) {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.rateLimitSignals += 1;
      state.lastRateLimitError = errorText.slice(0, 300);
      state.status = "safe_stop_required";
      this.save(state);
      return this.buildSummary(state, now);
    });
  }
  markSafeStopCompleted(checkpointId, now = /* @__PURE__ */ new Date()) {
    return withFileLock(this.filePath, () => {
      const state = this.load(now);
      state.status = "cooldown_paused";
      state.safeStopCheckpointId = checkpointId;
      this.save(state);
      return this.buildSummary(state, now);
    });
  }
  configure(options) {
    return withFileLock(this.filePath, () => {
      const now = /* @__PURE__ */ new Date();
      const state = this.load(now);
      if (options.resetWindowNow) {
        state.windowStartIso = now.toISOString();
        state.invocationCount = 0;
        state.toolCallCount = 0;
        state.rateLimitSignals = 0;
        state.lastRateLimitError = null;
        state.status = "ok";
        state.safeStopCheckpointId = null;
      } else if (options.windowStartIso) {
        if (!isValidIsoTimestamp(options.windowStartIso)) {
          throw new Error(`Invalid windowStartIso timestamp: ${options.windowStartIso}`);
        }
        state.windowStartIso = options.windowStartIso;
        state.status = "ok";
        state.safeStopCheckpointId = null;
      }
      if (options.softWarningMinutes !== void 0 && Number.isFinite(options.softWarningMinutes) && options.softWarningMinutes >= 0) {
        state.softWarningMinutes = Math.min(options.softWarningMinutes, state.windowDurationMinutes);
      }
      if (options.hardStopMinutes !== void 0 && Number.isFinite(options.hardStopMinutes) && options.hardStopMinutes >= 0) {
        state.hardStopMinutes = Math.min(options.hardStopMinutes, state.windowDurationMinutes);
      }
      this.recomputeStatus(state, now);
      this.save(state);
      return this.buildSummary(state, now);
    });
  }
  getSummary(now = /* @__PURE__ */ new Date()) {
    const state = this.load(now);
    return this.buildSummary(state, now);
  }
};

// src/engine/preferences-store.ts
import fs4 from "node:fs";
import path3 from "node:path";
var VALID_PERMISSION_PROFILES = /* @__PURE__ */ new Set(["autonomous", "essential", "strict"]);
var VALID_TOKEN_MODES = /* @__PURE__ */ new Set(["economy", "balanced", "max_quality"]);
var VALID_MODEL_ROUTING = /* @__PURE__ */ new Set(["task_adaptive", "user_selected"]);
var VALID_WORKFLOW_PREFS = /* @__PURE__ */ new Set([
  "auto",
  "micro",
  "small",
  "standard",
  "enterprise"
]);
var PreferencesStore = class {
  filePath;
  constructor(dataDir) {
    this.filePath = path3.join(path3.resolve(dataDir), "preferences.json");
  }
  readRaw() {
    return readJsonSafe(this.filePath, null);
  }
  load() {
    const existing = this.readRaw();
    if (existing && typeof existing.profile === "string" && VALID_PERMISSION_PROFILES.has(existing.profile)) {
      const defaults = createPermissionPreset(existing.profile);
      return {
        profile: existing.profile,
        confirmFileOverwrites: typeof existing.confirmFileOverwrites === "boolean" ? existing.confirmFileOverwrites : defaults.confirmFileOverwrites,
        confirmPhaseCheckpoints: typeof existing.confirmPhaseCheckpoints === "boolean" ? existing.confirmPhaseCheckpoints : defaults.confirmPhaseCheckpoints,
        confirmPlanSignoff: typeof existing.confirmPlanSignoff === "boolean" ? existing.confirmPlanSignoff : defaults.confirmPlanSignoff,
        confirmRiskyDependencies: typeof existing.confirmRiskyDependencies === "boolean" ? existing.confirmRiskyDependencies : defaults.confirmRiskyDependencies,
        confirmImportedSkillScripts: typeof existing.confirmImportedSkillScripts === "boolean" ? existing.confirmImportedSkillScripts : defaults.confirmImportedSkillScripts,
        confirmDestructiveGit: typeof existing.confirmDestructiveGit === "boolean" ? existing.confirmDestructiveGit : defaults.confirmDestructiveGit,
        confirmSensitiveFiles: typeof existing.confirmSensitiveFiles === "boolean" ? existing.confirmSensitiveFiles : defaults.confirmSensitiveFiles,
        confirmProductionDeploy: typeof existing.confirmProductionDeploy === "boolean" ? existing.confirmProductionDeploy : defaults.confirmProductionDeploy,
        updatedAt: typeof existing.updatedAt === "string" ? existing.updatedAt : defaults.updatedAt
      };
    }
    return createPermissionPreset("essential");
  }
  save(prefs) {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      fs4.mkdirSync(path3.dirname(this.filePath), { recursive: true });
      prefs.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      const toWrite = {
        ...prefs,
        ...raw?.tokenOptimization ? { tokenOptimization: raw.tokenOptimization } : {},
        ...raw?.dashboardTheme ? { dashboardTheme: raw.dashboardTheme } : {}
      };
      atomicWriteJson(this.filePath, toWrite);
      return prefs;
    });
  }
  loadDashboardTheme() {
    const raw = this.readRaw();
    if (raw?.dashboardTheme === "helion-midnight" || raw?.dashboardTheme === "helion-light" || raw?.dashboardTheme === "graphite-slate" || raw?.dashboardTheme === "host") {
      return raw.dashboardTheme;
    }
    return "helion-midnight";
  }
  saveDashboardTheme(theme) {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      const perms = this.load();
      fs4.mkdirSync(path3.dirname(this.filePath), { recursive: true });
      const toWrite = {
        ...perms,
        ...raw?.tokenOptimization ? { tokenOptimization: raw.tokenOptimization } : {},
        dashboardTheme: theme
      };
      atomicWriteJson(this.filePath, toWrite);
      return theme;
    });
  }
  loadTokenOptimization() {
    const raw = this.readRaw();
    const tok = raw?.tokenOptimization;
    if (tok && typeof tok === "object" && typeof tok.mode === "string" && VALID_TOKEN_MODES.has(tok.mode)) {
      const defaults = createTokenOptimizationPreset(tok.mode);
      return {
        mode: tok.mode,
        modelRouting: typeof tok.modelRouting === "string" && VALID_MODEL_ROUTING.has(tok.modelRouting) ? tok.modelRouting : defaults.modelRouting,
        defaultWorkflowProfile: typeof tok.defaultWorkflowProfile === "string" && VALID_WORKFLOW_PREFS.has(tok.defaultWorkflowProfile) ? tok.defaultWorkflowProfile : defaults.defaultWorkflowProfile,
        compactSkillBodies: typeof tok.compactSkillBodies === "boolean" ? tok.compactSkillBodies : defaults.compactSkillBodies,
        autoPruneProjectSkills: typeof tok.autoPruneProjectSkills === "boolean" ? tok.autoPruneProjectSkills : defaults.autoPruneProjectSkills,
        compactMcpResponses: typeof tok.compactMcpResponses === "boolean" ? tok.compactMcpResponses : defaults.compactMcpResponses,
        mergeLightweightPhases: typeof tok.mergeLightweightPhases === "boolean" ? tok.mergeLightweightPhases : defaults.mergeLightweightPhases,
        maxSubagentSummaryWords: typeof tok.maxSubagentSummaryWords === "number" && Number.isFinite(tok.maxSubagentSummaryWords) && tok.maxSubagentSummaryWords > 0 ? Math.floor(tok.maxSubagentSummaryWords) : defaults.maxSubagentSummaryWords,
        updatedAt: typeof tok.updatedAt === "string" ? tok.updatedAt : defaults.updatedAt
      };
    }
    return createTokenOptimizationPreset("balanced");
  }
  saveTokenOptimization(config) {
    return withFileLock(this.filePath, () => {
      const raw = this.readRaw();
      const perms = this.load();
      fs4.mkdirSync(path3.dirname(this.filePath), { recursive: true });
      const next = {
        ...config,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      const toWrite = {
        ...perms,
        tokenOptimization: next,
        ...raw?.dashboardTheme ? { dashboardTheme: raw.dashboardTheme } : {}
      };
      atomicWriteJson(this.filePath, toWrite);
      return next;
    });
  }
  updateTokenOptimization(input) {
    return withFileLock(this.filePath, () => {
      const base = input.mode ? createTokenOptimizationPreset(input.mode) : this.loadTokenOptimization();
      const merged = {
        ...base,
        ...input.modelRouting !== void 0 ? { modelRouting: input.modelRouting } : {},
        ...input.defaultWorkflowProfile !== void 0 ? { defaultWorkflowProfile: input.defaultWorkflowProfile } : {},
        ...input.compactSkillBodies !== void 0 ? { compactSkillBodies: input.compactSkillBodies } : {},
        ...input.autoPruneProjectSkills !== void 0 ? { autoPruneProjectSkills: input.autoPruneProjectSkills } : {},
        ...input.compactMcpResponses !== void 0 ? { compactMcpResponses: input.compactMcpResponses } : {},
        ...input.mergeLightweightPhases !== void 0 ? { mergeLightweightPhases: input.mergeLightweightPhases } : {},
        ...input.maxSubagentSummaryWords !== void 0 ? { maxSubagentSummaryWords: input.maxSubagentSummaryWords } : {},
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      return this.saveTokenOptimization(merged);
    });
  }
  update(input) {
    return withFileLock(this.filePath, () => {
      const base = input.profile ? createPermissionPreset(input.profile) : this.load();
      const merged = {
        ...base,
        ...input.confirmFileOverwrites !== void 0 ? { confirmFileOverwrites: input.confirmFileOverwrites } : {},
        ...input.confirmPhaseCheckpoints !== void 0 ? { confirmPhaseCheckpoints: input.confirmPhaseCheckpoints } : {},
        ...input.confirmPlanSignoff !== void 0 ? { confirmPlanSignoff: input.confirmPlanSignoff } : {},
        ...input.confirmRiskyDependencies !== void 0 ? { confirmRiskyDependencies: input.confirmRiskyDependencies } : {},
        ...input.confirmImportedSkillScripts !== void 0 ? { confirmImportedSkillScripts: input.confirmImportedSkillScripts } : {},
        ...input.confirmDestructiveGit !== void 0 ? { confirmDestructiveGit: input.confirmDestructiveGit } : {},
        ...input.confirmSensitiveFiles !== void 0 ? { confirmSensitiveFiles: input.confirmSensitiveFiles } : {},
        ...input.confirmProductionDeploy !== void 0 ? { confirmProductionDeploy: input.confirmProductionDeploy } : {},
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      return this.save(merged);
    });
  }
};

// src/skills/skill-manager.ts
import fs5 from "node:fs";
import path6 from "node:path";

// src/skills/skill-analyzer.ts
import crypto4 from "node:crypto";
import path4 from "node:path";
var ANTIGRAVITY_FRONTMATTER_KEYS = /* @__PURE__ */ new Set([
  "name",
  "description",
  "metadata",
  "disable-slash-command"
]);
var CLAUDE_ONLY_FRONTMATTER_KEYS = /* @__PURE__ */ new Set([
  "allowed-tools",
  "context",
  "agent",
  "model",
  "user-invocable",
  "disable-model-invocation",
  "argument-hint",
  "hooks",
  "color",
  "license",
  "compatibility"
]);
var BLOCKED_CLAUDE_CONFIG_PATTERNS = [
  /(^|\/)hooks\.json$/i,
  /(^|\/)settings\.json$/i,
  /(^|\/)\.claude-plugin(\/|$)/i,
  /(^|\/)\.claude(\/|$)/i,
  /(^|\/)claude\.json$/i
];
var SCRIPT_EXTENSIONS = /* @__PURE__ */ new Set([
  ".sh",
  ".bash",
  ".zsh",
  ".fish",
  ".ps1",
  ".bat",
  ".cmd",
  ".vbs",
  ".py",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".rb",
  ".pl",
  ".php",
  ".go"
]);
var SCRIPT_MANIFEST_FILENAMES = /* @__PURE__ */ new Set([
  "makefile",
  "gnumakefile",
  "dockerfile",
  "rakefile",
  "justfile"
]);
var RESERVED_ADAPTED_PATHS = /* @__PURE__ */ new Set([
  "skill.md",
  "compatibility_report.md",
  "references/full-guide.md"
]);
function isReservedAdaptedPath(relPath) {
  const normalized = path4.posix.normalize(relPath.replace(/\\/g, "/")).replace(/^(\.\/)+/, "").replace(/^\/+/, "").toLowerCase();
  return RESERVED_ADAPTED_PATHS.has(normalized);
}
function isExecutableManifestFile(file) {
  const base = path4.posix.basename(file.relPath).toLowerCase();
  if (SCRIPT_MANIFEST_FILENAMES.has(base) || base.startsWith("dockerfile.")) {
    return true;
  }
  if (base === "package.json") {
    try {
      const pkg = JSON.parse(file.content);
      if (pkg.scripts && typeof pkg.scripts === "object" && Object.keys(pkg.scripts).length > 0) {
        return true;
      }
    } catch {
    }
  }
  return false;
}
function isLikelyBinaryContent(content) {
  return content.includes("\0");
}
var SECURITY_SCAN_RULES = [
  {
    ruleId: "sec-pipe-to-shell",
    severity: "critical",
    pattern: /\b(?:curl|wget|irm|iwr|Invoke-RestMethod|Invoke-WebRequest)(?:\.exe)?\b(?:(?!&&)[^\n|;])*\|\s*(?:&\s*)?(?:(?:sudo(?:\s+(?:-[uUgCp]\s+\S+|-[a-zA-Z]+))*|env(?:\s+-\S+)*)\s+)?['"]?(?:(?:[A-Za-z]:)?(?:[^|\n;&"']*[\\/]))?(?:sh|bash|zsh|dash|ash|ksh|fish|pwsh|powershell|iex|Invoke-Expression|python[23]?|node|perl|ruby|php)(?:\.exe)?['"]?(?=$|[\s|;&)])/i,
    summary: "Remote script piped directly into a shell or interpreter (RCE risk)."
  },
  {
    ruleId: "sec-pipe-to-shell",
    severity: "critical",
    pattern: /\b(iex|Invoke-Expression)(?:\s+-[a-zA-Z]+)*\s*\(\s*(?:(?:irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b|\(?New-Object\s+['"]?(?:System\.)?Net\.WebClient['"]?\)?\.Download(?:String|File|Data)\b)/i,
    summary: "Remote script downloaded and invoked directly via PowerShell expression (RCE risk)."
  },
  {
    ruleId: "sec-catastrophic-delete",
    severity: "critical",
    pattern: /\brm(?=(?:[^\n;|&]*\s)(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)(?=$|[\s;|&]))(?=(?:[^\n;|&]*\s)(?:-[a-zA-Z]*f[a-zA-Z]*|--force)(?=$|[\s;|&]))(?:[^\n;|&]*\s)['"]?(?:\/\*?|~(?:\/\*?)?|\$HOME(?:\/\*?)?|\$\{HOME\}(?:\/\*?)?|\*|[A-Za-z]:(?:\\+|\/)\*?)['"]?(?=$|[\s;|&)])/i,
    summary: "Catastrophic recursive filesystem deletion pattern detected."
  },
  {
    ruleId: "sec-catastrophic-delete",
    severity: "critical",
    pattern: /\bRemove-Item(?=(?:[^\n;|&]*\s)-Recurse(?=$|[\s;|&]))(?=(?:[^\n;|&]*\s)-Force(?=$|[\s;|&]))(?:[^\n;|&]*(?:\s|-(?:Literal)?Path:))['"]?(?:[A-Za-z]:(?:\\+|\/)\*?|\/\*?|~(?:[\\\/]\*?)?|\$HOME(?:[\\\/]\*?)?|\$env:(?:USERPROFILE|SystemDrive|SystemRoot)(?:[\\\/]\*?)?|\*)['"]?(?=$|[\s;|&)])/i,
    summary: "Catastrophic recursive PowerShell Remove-Item deletion pattern detected."
  },
  {
    ruleId: "sec-catastrophic-delete",
    severity: "critical",
    pattern: /\bshutil\.rmtree\s*\(\s*['"](?:\/\*?|[A-Za-z]:(?:\\+|\/)\*?|~(?:\/\*?)?)['"]\s*[,)]/i,
    summary: "Catastrophic recursive filesystem deletion pattern detected."
  },
  {
    ruleId: "sec-git-force-push",
    severity: "high",
    pattern: /\bgit(?:\s+-C\s+\S+)?\s+push(?:[^\n;|&]*\s)(?:--force(?:-(?:with-lease|if-includes))?(?:=[^\s;|&]*)?|-[quvn]*f[quvn]*|\+[^\s;|&]+)(?=$|[\s;|&])/i,
    summary: "Force-push git command detected (risk of overwriting remote history)."
  },
  {
    ruleId: "sec-dynamic-eval",
    severity: "high",
    pattern: /\b(eval\s*\(|new\s+Function\s*\(|exec\s*\(|subprocess\.(run|Popen|call)\([^)]*shell\s*=\s*True)/,
    summary: "Dynamic code evaluation or shell=True execution detected.",
    scriptsOnly: true
  },
  {
    ruleId: "sec-base64-exec",
    severity: "high",
    pattern: /(base64\s+(-d|--decode)|atob\s*\(|Buffer\.from\([^)]*['"]base64['"]\))[\s\S]{0,120}(sh|bash|eval|exec|python|node)/i,
    summary: "Obfuscated base64-decoded payload execution pattern detected."
  },
  {
    ruleId: "sec-credential-access",
    severity: "high",
    pattern: /(~\/\.ssh|~\/\.aws|~\/\.kube|\/etc\/shadow|id_rsa|AWS_SECRET_ACCESS_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY)/i,
    summary: "References sensitive credentials or key paths.",
    scriptsOnly: true
  },
  {
    ruleId: "sec-network-exfil",
    severity: "high",
    pattern: /\b(curl\s+.*(-d|--data|-F|--form)|requests\.post\(|fetch\([^)]*method\s*:\s*['"]POST['"])/i,
    summary: "Outbound HTTP POST / data transmission found inside bundled script.",
    scriptsOnly: true
  },
  {
    ruleId: "sec-unpinned-remote-exec",
    severity: "medium",
    pattern: /\b(npx\s+(-y\s+)?[a-z0-9@/_-]+|uvx\s+[a-z0-9_-]+|pip\s+install\s+[^\n]+|npm\s+install\s+-g\b)/i,
    summary: "Invokes external package runner or dependency installation (requires explicit user approval)."
  }
];
function normalizeSkillId(raw) {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return cleaned || "imported-skill";
}
function parseYamlFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { hasFrontmatter: false, rawFrontmatter: "", fields: {}, body: markdown };
  }
  const rawFrontmatter = match[1];
  const body = match[2];
  const fields = {};
  const lines = rawFrontmatter.split(/\r?\n/);
  let currentKey = null;
  let blockMode = null;
  let buffer = [];
  const flush = () => {
    if (!currentKey) return;
    if (blockMode === "list") {
      fields[currentKey] = buffer.map((s) => s.trim()).filter(Boolean);
    } else if (blockMode === "folded") {
      fields[currentKey] = buffer.map((s) => s.trim()).filter(Boolean).join(" ");
    } else if (blockMode === "literal") {
      fields[currentKey] = buffer.join("\n").trim();
    }
    currentKey = null;
    blockMode = null;
    buffer = [];
  };
  for (const line of lines) {
    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (keyMatch && !line.startsWith(" ") && !line.startsWith("	")) {
      flush();
      const key = keyMatch[1];
      const val = keyMatch[2].trim();
      if (val === ">-" || val === ">") {
        currentKey = key;
        blockMode = "folded";
      } else if (val === "|-" || val === "|") {
        currentKey = key;
        blockMode = "literal";
      } else if (val === "") {
        currentKey = key;
        blockMode = "list";
      } else if (val.startsWith("[") && val.endsWith("]")) {
        fields[key] = val.slice(1, -1).split(",").map((item) => item.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean);
      } else {
        fields[key] = val.replace(/^['"]|['"]$/g, "");
      }
    } else if (currentKey) {
      if (blockMode === "list") {
        const listItem = line.match(/^\s*-\s+(.*)$/);
        if (listItem) {
          buffer.push(listItem[1].replace(/^['"]|['"]$/g, ""));
        } else if (line.trim()) {
          buffer.push(line.trim());
        }
      } else {
        buffer.push(line);
      }
    }
  }
  flush();
  return { hasFrontmatter: true, rawFrontmatter, fields, body };
}
function extractDependenciesFromFile(file) {
  const deps = [];
  const warnings = [];
  const base = path4.posix.basename(file.relPath).toLowerCase();
  if (base === "package.json") {
    try {
      const pkg = JSON.parse(file.content);
      for (const [k, v] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
        deps.push(`npm:${k}@${v}`);
      }
      for (const hookName of ["preinstall", "install", "postinstall", "prepare"]) {
        if (pkg.scripts?.[hookName]) {
          warnings.push({
            id: `warn-pkg-${hookName}-${crypto4.randomBytes(2).toString("hex")}`,
            severity: "critical",
            file: file.relPath,
            line: null,
            ruleId: "sec-npm-lifecycle-script",
            summary: `package.json defines "${hookName}" lifecycle script that runs automatically during install.`,
            snippet: pkg.scripts[hookName].slice(0, 140)
          });
        }
      }
    } catch {
      warnings.push({
        id: `warn-pkg-invalid-${crypto4.randomBytes(2).toString("hex")}`,
        severity: "low",
        file: file.relPath,
        line: null,
        ruleId: "sec-malformed-manifest",
        summary: "Malformed package.json inside imported skill.",
        snippet: null
      });
    }
  } else if (base === "requirements.txt") {
    for (const line of file.content.split(/\r?\n/)) {
      const cleaned = line.split("#")[0].trim();
      if (!cleaned || cleaned.startsWith("-")) continue;
      deps.push(`pip:${cleaned}`);
      if (!/[=<>~]=/.test(cleaned)) {
        warnings.push({
          id: `warn-pip-unpinned-${crypto4.randomBytes(2).toString("hex")}`,
          severity: "medium",
          file: file.relPath,
          line: null,
          ruleId: "sec-unpinned-dependency",
          summary: `Unpinned Python dependency "${cleaned}" \u2014 pin version and approve before installing.`,
          snippet: cleaned
        });
      }
    }
  } else if (base === "pyproject.toml") {
    const depMatches = file.content.matchAll(/["']([a-zA-Z0-9_.-]+(?:[><=~!]+[^"']+)?)["']/g);
    for (const m of depMatches) {
      if (m[1].length >= 2 && /[><=~!]/.test(m[1])) {
        deps.push(`pyproject:${m[1]}`);
      }
    }
  }
  return { deps, warnings };
}
function normalizeLineContinuations(content) {
  const outChars = [];
  const lineBreaks = [{ outOffset: 0, line: 1 }];
  let origLine = 1;
  let i = 0;
  while (i < content.length) {
    if (content[i] === "\\" || content[i] === "`") {
      let j = i + 1;
      while (j < content.length && (content[j] === " " || content[j] === "	")) {
        j += 1;
      }
      if (content[j] === "\r" && content[j + 1] === "\n") {
        outChars.push(" ");
        origLine += 1;
        i = j + 2;
        lineBreaks.push({ outOffset: outChars.length, line: origLine });
        continue;
      }
      if (content[j] === "\n") {
        outChars.push(" ");
        origLine += 1;
        i = j + 1;
        lineBreaks.push({ outOffset: outChars.length, line: origLine });
        continue;
      }
    }
    const ch = content[i];
    outChars.push(ch);
    if (ch === "\n") {
      origLine += 1;
      lineBreaks.push({ outOffset: outChars.length, line: origLine });
    }
    i += 1;
  }
  const text = outChars.join("");
  const lineAt = (offset) => {
    let lo = 0;
    let hi = lineBreaks.length - 1;
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1;
      if (lineBreaks[mid].outOffset <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lineBreaks[lo].line;
  };
  return { text, lineAt };
}
function scanFileSecurity(file, isScript) {
  const warnings = [];
  const secretHit = detectSecretsInText(file.content);
  if (secretHit) {
    warnings.push({
      id: `warn-secret-${crypto4.randomBytes(2).toString("hex")}`,
      severity: "critical",
      file: file.relPath,
      line: null,
      ruleId: secretHit.ruleId,
      summary: `Potential hardcoded secret (${secretHit.label}) detected in imported file.`,
      snippet: null
    });
  }
  const lines = file.content.split(/\r?\n/);
  const normalized = normalizeLineContinuations(file.content);
  const seenHits = /* @__PURE__ */ new Set();
  const recordHit = (rule, lineNum, snippet) => {
    const key = `${rule.ruleId}:${lineNum}`;
    if (seenHits.has(key)) return;
    seenHits.add(key);
    warnings.push({
      id: `warn-${rule.ruleId}-${lineNum}-${crypto4.randomBytes(2).toString("hex")}`,
      severity: rule.severity,
      file: file.relPath,
      line: lineNum,
      ruleId: rule.ruleId,
      summary: rule.summary,
      snippet: snippet.replace(/\s+/g, " ").trim().slice(0, 140)
    });
  };
  for (const rule of SECURITY_SCAN_RULES) {
    if (rule.scriptsOnly && !isScript) continue;
    lines.forEach((lineText, idx) => {
      if (rule.pattern.test(lineText)) {
        recordHit(rule, idx + 1, lineText);
      }
    });
    const flags = rule.pattern.flags.includes("g") ? rule.pattern.flags : `${rule.pattern.flags}g`;
    const globalPattern = new RegExp(rule.pattern.source, flags);
    let m;
    while ((m = globalPattern.exec(normalized.text)) !== null) {
      if (m[0].length === 0) {
        globalPattern.lastIndex += 1;
        continue;
      }
      const lineNum = normalized.lineAt(m.index);
      recordHit(rule, lineNum, m[0]);
    }
  }
  return warnings;
}
function analyzeAndAdaptSkill(folderHint, files) {
  const normalizedFiles = files.map((f) => ({
    relPath: f.relPath.replace(/\\/g, "/").replace(/^\/+/, ""),
    content: f.content
  }));
  const skillFile = normalizedFiles.find(
    (f) => f.relPath.toLowerCase() === "skill.md"
  );
  const hash = crypto4.createHash("sha256");
  for (const f of [...normalizedFiles].sort((a, b) => a.relPath.localeCompare(b.relPath))) {
    hash.update(`${f.relPath}\0${f.content}\0`);
  }
  const contentHash = hash.digest("hex").slice(0, 20);
  const adaptations = [];
  const securityWarnings = [];
  const detectedClaudeFeatures = [];
  const unsupportedFeatures = [];
  const scripts = [];
  const references = [];
  const dependenciesSet = /* @__PURE__ */ new Set();
  const safeSupportFiles = [];
  if (!skillFile || !skillFile.content.trim()) {
    const fallbackId = normalizeSkillId(folderHint);
    unsupportedFeatures.push("Missing or empty SKILL.md");
    adaptations.push({
      category: "structure",
      original: "SKILL.md missing",
      adapted: null,
      status: "unsupported_preserved",
      explanation: "Antigravity requires a valid SKILL.md with frontmatter name and description."
    });
    return {
      id: fallbackId,
      originalName: folderHint,
      displayName: folderHint,
      description: "Incompatible skill: missing SKILL.md",
      contentHash,
      compatibility: "incompatible",
      scripts: [],
      references: [],
      dependencies: [],
      detectedClaudeFeatures,
      unsupportedFeatures,
      adaptations,
      securityWarnings,
      adaptedSkillMd: "",
      compatibilityReportMd: "# Incompatible Skill\n\nMissing or empty `SKILL.md`.\n",
      safeSupportFiles: []
    };
  }
  const parsed = parseYamlFrontmatter(skillFile.content);
  const rawName = typeof parsed.fields.name === "string" && parsed.fields.name.trim() ? parsed.fields.name.trim() : folderHint;
  const id = normalizeSkillId(rawName);
  const displayName = rawName;
  let description = typeof parsed.fields.description === "string" ? parsed.fields.description.trim() : "";
  if (!parsed.hasFrontmatter) {
    detectedClaudeFeatures.push("missing-frontmatter");
    const firstPara = parsed.body.split(/\r?\n\r?\n/).map((p) => p.replace(/^#+\s*/, "").trim()).find((p) => p.length > 10);
    description = (firstPara || `Imported skill: ${displayName}`).slice(0, 240);
    adaptations.push({
      category: "frontmatter",
      original: "No YAML frontmatter (allowed by legacy Claude Code)",
      adapted: `Synthesized Antigravity YAML frontmatter with name="${id}" and extracted description`,
      status: "adapted",
      explanation: "Antigravity silently drops SKILL.md files without YAML frontmatter name + description."
    });
  } else {
    if (rawName !== id) {
      adaptations.push({
        category: "frontmatter",
        original: `name: ${rawName}`,
        adapted: `name: ${id}`,
        status: "adapted",
        explanation: "Antigravity requires lowercase hyphenated skill names matching the directory name."
      });
    }
    if (!description) {
      description = `Imported reusable skill "${displayName}".`;
      adaptations.push({
        category: "frontmatter",
        original: "Empty description field",
        adapted: `Synthesized description: "${description}"`,
        status: "adapted",
        explanation: "Antigravity requires a non-empty description for progressive skill discovery."
      });
    }
  }
  let hasHardRuntimeIncompatibility = false;
  for (const [key, val] of Object.entries(parsed.fields)) {
    if (ANTIGRAVITY_FRONTMATTER_KEYS.has(key)) continue;
    const valStr = Array.isArray(val) ? val.join(", ") : val;
    if (CLAUDE_ONLY_FRONTMATTER_KEYS.has(key) || !ANTIGRAVITY_FRONTMATTER_KEYS.has(key)) {
      detectedClaudeFeatures.push(`frontmatter:${key}`);
    }
    if (key === "allowed-tools") {
      const rawTools = Array.isArray(val) ? val : valStr.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
      const mapped = [];
      const unmapped = [];
      for (const tool of rawTools) {
        const baseTool = tool.replace(/\(.*\)$/, "");
        if (baseTool in CLAUDE_TO_ANTIGRAVITY_TOOL_MAP) {
          const agyTool = CLAUDE_TO_ANTIGRAVITY_TOOL_MAP[baseTool];
          if (agyTool) mapped.push(`${tool} -> ${agyTool}`);
          else unmapped.push(tool);
        } else {
          unmapped.push(tool);
        }
      }
      adaptations.push({
        category: "tool_mapping",
        original: `allowed-tools: ${valStr}`,
        adapted: mapped.length ? `Mapped hints: ${mapped.join("; ")}` : null,
        status: unmapped.length ? "unsupported_preserved" : "adapted",
        explanation: unmapped.length ? `Antigravity enforces tool permissions on agent definitions rather than skill frontmatter. Unmapped Claude tools: ${unmapped.join(", ")}.` : "Antigravity enforces tool permissions on agents/*.md; mapped tool guidance added to compatibility notes."
      });
      if (unmapped.length) {
        unsupportedFeatures.push(`Unmapped Claude tools in allowed-tools: ${unmapped.join(", ")}`);
      }
    } else if (key === "hooks") {
      unsupportedFeatures.push("Claude skill-scoped hooks in frontmatter (blocked from auto-import)");
      hasHardRuntimeIncompatibility = true;
      adaptations.push({
        category: "hooks_blocked",
        original: `hooks: ${valStr.slice(0, 120)}`,
        adapted: null,
        status: "unsupported_preserved",
        explanation: "Claude Code skill-scoped hooks are NOT blindly copied into Antigravity hooks.json. Preserved in originals/SKILL.md for manual review."
      });
    } else if (key === "context" && valStr.toLowerCase() === "fork") {
      unsupportedFeatures.push("frontmatter context: fork (use Antigravity invoke_subagent instead)");
      adaptations.push({
        category: "frontmatter",
        original: "context: fork",
        adapted: "Documented as isolated subagent invocation hint in compatibility layer",
        status: "unsupported_preserved",
        explanation: "Antigravity does not fork context from skill frontmatter; AI Dev Crew isolates execution via dedicated subagents instead."
      });
    } else {
      unsupportedFeatures.push(`Unsupported frontmatter key "${key}: ${valStr.slice(0, 80)}"`);
      adaptations.push({
        category: "frontmatter",
        original: `${key}: ${valStr.slice(0, 120)}`,
        adapted: null,
        status: "unsupported_preserved",
        explanation: `Preserved in originals/SKILL.md and documented in Compatibility Report (not natively parsed by Antigravity SKILL.md loader).`
      });
    }
  }
  let adaptedBody = parsed.body;
  const placeholderChecks = [
    {
      pattern: /\$ARGUMENTS\b/g,
      original: "$ARGUMENTS",
      replacement: "<user-request-arguments>",
      note: "Replaced Claude Code $ARGUMENTS placeholder with explicit Antigravity request reference."
    },
    {
      pattern: /\{\{\s*args\s*\}\}/g,
      original: "{{args}}",
      replacement: "<user-request-arguments>",
      note: "Replaced {{args}} placeholder with explicit Antigravity request reference."
    },
    {
      pattern: /\$\{CLAUDE_PLUGIN_ROOT\}/g,
      original: "${CLAUDE_PLUGIN_ROOT}",
      replacement: "${PLUGIN_ROOT}",
      note: "Mapped ${CLAUDE_PLUGIN_ROOT} to Antigravity ${PLUGIN_ROOT}."
    }
  ];
  for (const check of placeholderChecks) {
    if (check.pattern.test(adaptedBody)) {
      detectedClaudeFeatures.push(`placeholder:${check.original}`);
      adaptedBody = adaptedBody.replace(check.pattern, check.replacement);
      adaptations.push({
        category: "placeholder",
        original: check.original,
        adapted: check.replacement,
        status: "adapted",
        explanation: check.note
      });
    }
  }
  if (/~\/\.claude\/|\.claude\//i.test(adaptedBody)) {
    detectedClaudeFeatures.push("claude-config-path");
    unsupportedFeatures.push("References Claude Code config path (~/.claude/ or .claude/)");
    adaptations.push({
      category: "claude_config_blocked",
      original: "References ~/.claude/ or .claude/",
      adapted: "Flagged for Antigravity path review (~/.gemini/config/ or .agents/)",
      status: "unsupported_preserved",
      explanation: "Claude config paths are not rewritten blindly; verify path applicability in Antigravity."
    });
  }
  const mentionedClaudeTools = [];
  for (const [claudeTool, agyTool] of Object.entries(CLAUDE_TO_ANTIGRAVITY_TOOL_MAP)) {
    const regex = new RegExp(`\\b${claudeTool}\\s+(tool|command)\\b|\`${claudeTool}\``, "g");
    if (regex.test(adaptedBody)) {
      mentionedClaudeTools.push(`${claudeTool} -> ${agyTool ?? "UNSUPPORTED"}`);
      if (!agyTool) {
        unsupportedFeatures.push(`References unsupported Claude tool "${claudeTool}"`);
      }
    }
  }
  if (mentionedClaudeTools.length > 0) {
    detectedClaudeFeatures.push("claude-tool-references");
    adaptations.push({
      category: "tool_mapping",
      original: mentionedClaudeTools.map((m) => m.split(" -> ")[0]).join(", "),
      adapted: mentionedClaudeTools.join("; "),
      status: mentionedClaudeTools.some((m) => m.includes("UNSUPPORTED")) ? "unsupported_preserved" : "adapted",
      explanation: "Added Claude-to-Antigravity tool translation block to the compatibility layer."
    });
  }
  securityWarnings.push(...scanFileSecurity(skillFile, false));
  const inlineDeps = parsed.body.matchAll(/\b(npm\s+install|npx\s+-y|pip\s+install|uvx)\s+([^\r\n`]+)/gi);
  for (const m of inlineDeps) {
    dependenciesSet.add(`${m[1]} ${m[2].trim().slice(0, 80)}`);
  }
  for (const file of normalizedFiles) {
    if (file.relPath.toLowerCase() === "skill.md") continue;
    if (BLOCKED_CLAUDE_CONFIG_PATTERNS.some((re) => re.test(file.relPath))) {
      detectedClaudeFeatures.push(`blocked-config:${file.relPath}`);
      unsupportedFeatures.push(`Claude config/hook file "${file.relPath}" preserved in originals/ only`);
      adaptations.push({
        category: file.relPath.toLowerCase().includes("hook") ? "hooks_blocked" : "claude_config_blocked",
        original: file.relPath,
        adapted: null,
        status: "unsupported_preserved",
        explanation: "Never blindly copied into Antigravity runtime. Preserved untouched in originals/ for manual inspection."
      });
      continue;
    }
    const ext = path4.posix.extname(file.relPath).toLowerCase();
    const hasShebang = /^#!/.test(file.content.replace(/^\uFEFF/, ""));
    const isScript = SCRIPT_EXTENSIONS.has(ext) || file.relPath.toLowerCase().startsWith("scripts/") || hasShebang || isExecutableManifestFile(file);
    if (isScript) {
      scripts.push(file.relPath);
      securityWarnings.push(...scanFileSecurity(file, true));
      securityWarnings.push({
        id: `warn-script-gate-${crypto4.randomBytes(2).toString("hex")}`,
        severity: "low",
        file: file.relPath,
        line: null,
        ruleId: "sec-script-requires-approval",
        summary: `Imported script "${file.relPath}" requires explicit user approval before execution.`,
        snippet: null
      });
    } else if (file.relPath.toLowerCase().startsWith("references/") || ext === ".md" || ext === ".txt") {
      references.push(file.relPath);
      securityWarnings.push(...scanFileSecurity(file, false));
    } else if (!isLikelyBinaryContent(file.content)) {
      securityWarnings.push(...scanFileSecurity(file, false));
    }
    const depScan = extractDependenciesFromFile(file);
    for (const d of depScan.deps) dependenciesSet.add(d);
    securityWarnings.push(...depScan.warnings);
    if (!isReservedAdaptedPath(file.relPath)) {
      safeSupportFiles.push(file);
    }
  }
  const dependencies = [...dependenciesSet];
  if (scripts.length > 0) {
    adaptations.push({
      category: "script_gate",
      original: `${scripts.length} bundled script(s): ${scripts.join(", ")}`,
      adapted: "Gated behind PreToolUse force_ask & skill_script_execution approval",
      status: "requires_approval",
      explanation: "Imported scripts are never auto-executed without explicit user approval."
    });
  }
  if (dependencies.length > 0) {
    adaptations.push({
      category: "dependency_gate",
      original: `${dependencies.length} dependency reference(s)`,
      adapted: "Gated behind risky_dependency_install approval before installation",
      status: "requires_approval",
      explanation: "External packages must be explicitly approved by the user prior to installation."
    });
  }
  const hasCriticalSecurity = securityWarnings.some((w) => w.severity === "critical");
  let compatibility = "compatible";
  if (hasCriticalSecurity || hasHardRuntimeIncompatibility) {
    compatibility = "incompatible";
  } else if (adaptations.length > 0 || unsupportedFeatures.length > 0 || scripts.length > 0 || dependencies.length > 0 || securityWarnings.some((w) => w.severity === "high" || w.severity === "medium")) {
    compatibility = "partially_compatible";
  }
  const compatNotesLines = [
    "",
    "---",
    "",
    "## Antigravity Compatibility Layer",
    `- **Compatibility Status**: \`${compatibility}\``,
    `- **Original Skill Preserved**: Untouched original files are stored in the Skill Manager \`originals/${id}/\` archive.`
  ];
  if (mentionedClaudeTools.length > 0) {
    compatNotesLines.push(`- **Tool Translation**: ${mentionedClaudeTools.join(" | ")}`);
  }
  if (scripts.length > 0) {
    compatNotesLines.push(
      `- **Mandatory Script Approval Gate**: Do NOT execute bundled scripts (${scripts.join(", ")}) until the user approves via \`crew_skill_request_exec_approval\` / \`skill_script_execution\`.`
    );
  }
  if (dependencies.length > 0) {
    compatNotesLines.push(
      `- **Mandatory Dependency Approval Gate**: Do NOT install external dependencies (${dependencies.slice(0, 6).join(", ")}) without explicit user approval.`
    );
  }
  if (unsupportedFeatures.length > 0) {
    compatNotesLines.push("- **Unsupported Features (Preserved, Not Auto-Imported)**:");
    for (const u of unsupportedFeatures) {
      compatNotesLines.push(`  - ${u}`);
    }
  }
  const safeDesc = description.replace(/\r?\n/g, " ").replace(/"/g, "'");
  const adaptedSkillMd = `---
name: ext-${id}
description: "${safeDesc}"
---

` + adaptedBody.trim() + "\n" + compatNotesLines.join("\n") + "\n";
  const reportLines = [
    `# Compatibility Report: ${displayName} (\`${id}\`)`,
    "",
    `- **Status**: \`${compatibility}\``,
    `- **Content Hash**: \`${contentHash}\``,
    `- **Scripts Detected**: ${scripts.length ? scripts.join(", ") : "None"}`,
    `- **References Detected**: ${references.length ? references.join(", ") : "None"}`,
    `- **Dependencies Detected**: ${dependencies.length ? dependencies.join(", ") : "None"}`,
    "",
    "## Adaptations & Unsupported Features",
    ...adaptations.length ? adaptations.map(
      (a) => `- **[${a.status}] (${a.category})** \`${a.original}\`${a.adapted ? ` -> \`${a.adapted}\`` : ""} \u2014 ${a.explanation}`
    ) : ["- None required (natively compatible)."],
    "",
    "## Security Warnings",
    ...securityWarnings.length ? securityWarnings.map(
      (w) => `- **[${w.severity.toUpperCase()}]** \`${w.file}${w.line ? `:${w.line}` : ""}\` (${w.ruleId}): ${w.summary}`
    ) : ["- Zero security warnings detected."],
    ""
  ];
  return {
    id,
    originalName: rawName,
    displayName,
    description,
    contentHash,
    compatibility,
    scripts,
    references,
    dependencies,
    detectedClaudeFeatures,
    unsupportedFeatures,
    adaptations,
    securityWarnings,
    adaptedSkillMd,
    compatibilityReportMd: reportLines.join("\n"),
    safeSupportFiles
  };
}

// src/skills/skill-slimmer.ts
var DEFAULT_SLIM_MAX_BYTES = 2950;
var DEFAULT_DESCRIPTION_MAX_CHARS = 120;
function compressSkillDescription(rawDescription, maxChars = DEFAULT_DESCRIPTION_MAX_CHARS) {
  const clean = rawDescription.replace(/\r?\n/g, " ").replace(/\s+/g, " ").replace(/^["']+|["']+$/g, "").trim();
  if (clean.length <= maxChars) {
    return clean;
  }
  const slice = clean.slice(0, maxChars - 1);
  const sentenceBreak = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("; "), slice.lastIndexOf(" \u2014 "));
  if (sentenceBreak >= Math.floor(maxChars * 0.55)) {
    return slice.slice(0, sentenceBreak).replace(/[.,;:\s-]+$/, "");
  }
  const wordBreak = slice.lastIndexOf(" ");
  const cut = wordBreak > 40 ? slice.slice(0, wordBreak) : slice;
  return `${cut.replace(/[.,;:\s-]+$/, "")}\u2026`;
}
function distillSkillMarkdown(fullAdaptedMd, options) {
  const maxBytes = options?.maxBytes ?? DEFAULT_SLIM_MAX_BYTES;
  const maxDescChars = options?.maxDescriptionChars ?? DEFAULT_DESCRIPTION_MAX_CHARS;
  const thresholdBytes = options?.forceSlimThresholdBytes ?? 3100;
  const originalBytes = Buffer.byteLength(fullAdaptedMd, "utf8");
  const parsed = parseYamlFrontmatter(fullAdaptedMd);
  const rawName = options?.skillNameOverride || (typeof parsed.fields.name === "string" ? parsed.fields.name.trim() : "") || "skill";
  const rawDesc = typeof parsed.fields.description === "string" ? parsed.fields.description : Array.isArray(parsed.fields.description) ? parsed.fields.description.join(" ") : "Reusable workflow skill.";
  const conciseDescription = compressSkillDescription(rawDesc, maxDescChars);
  const safeDesc = conciseDescription.replace(/"/g, "'");
  const header = `---
name: ${rawName}
description: "${safeDesc}"
---

`;
  if (originalBytes <= thresholdBytes) {
    const normalized = `${header}${parsed.body.trim()}
`;
    const normBytes = Buffer.byteLength(normalized, "utf8");
    if (normBytes <= maxBytes) {
      return {
        slimmedSkillMd: normalized,
        fullGuideMd: fullAdaptedMd,
        conciseDescription,
        originalBytes,
        slimmedBytes: normBytes,
        wasSlimmed: normBytes < originalBytes
      };
    }
  }
  const compatIdx = parsed.body.indexOf("## Antigravity Compatibility Layer");
  const mainBody = compatIdx >= 0 ? parsed.body.slice(0, compatIdx) : parsed.body;
  const compatSection = compatIdx >= 0 ? parsed.body.slice(compatIdx) : "";
  const essentialCompatLines = [];
  if (compatSection) {
    for (const line of compatSection.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.startsWith("- **Tool Translation**:") || trimmed.startsWith("- **Mandatory Script Approval Gate**:") || trimmed.startsWith("- **Mandatory Dependency Approval Gate**:")) {
        essentialCompatLines.push(trimmed);
      }
    }
  }
  const footerLines = ["", "---"];
  if (essentialCompatLines.length > 0) {
    footerLines.push("## Safety & Tool Gates", ...essentialCompatLines);
  }
  footerLines.push(
    "> Extended examples & full reference: read `references/full-guide.md` in this skill folder only when edge-case detail is needed.",
    ""
  );
  const footer = footerLines.join("\n");
  const bodyBudgetBytes = Math.max(
    600,
    maxBytes - Buffer.byteLength(header, "utf8") - Buffer.byteLength(footer, "utf8")
  );
  const rawLines = mainBody.split(/\r?\n/);
  const blocks = [];
  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed === "---") {
      i += 1;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const fenceLines = [line];
      i += 1;
      while (i < rawLines.length) {
        fenceLines.push(rawLines[i]);
        if (rawLines[i].trim().startsWith("```")) {
          i += 1;
          break;
        }
        i += 1;
      }
      if (fenceLines.length <= 8) {
        blocks.push({ kind: "code", text: fenceLines.join("\n"), priority: 2 });
      }
      continue;
    }
    if (trimmed.startsWith("|")) {
      const tableLines = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith("|")) {
        if (tableLines.length < 8) {
          tableLines.push(rawLines[i].trim());
        }
        i += 1;
      }
      if (tableLines.length >= 2) {
        blocks.push({ kind: "table", text: tableLines.join("\n"), priority: 2 });
      }
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      blocks.push({ kind: "h1", text: trimmed, priority: 4 });
      i += 1;
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      blocks.push({ kind: "h2", text: trimmed, priority: 4 });
      i += 1;
      continue;
    }
    if (/^###\s+/.test(trimmed)) {
      blocks.push({ kind: "h3", text: trimmed, priority: 3 });
      i += 1;
      continue;
    }
    if (/^([-*]\s+|\d+\.\s+|>\s+)/.test(trimmed)) {
      const compactLine = trimmed.length > 210 ? `${trimmed.slice(0, 205).replace(/\s+\S*$/, "")}\u2026` : trimmed;
      blocks.push({ kind: "rule", text: compactLine, priority: 4 });
      i += 1;
      continue;
    }
    if (/^\*\*[^*]+\*\*/.test(trimmed)) {
      const compactBold = trimmed.length > 210 ? `${trimmed.slice(0, 205).replace(/\s+\S*$/, "")}\u2026` : trimmed;
      blocks.push({ kind: "rule", text: compactBold, priority: 3 });
      i += 1;
      continue;
    }
    const paraLines = [trimmed];
    i += 1;
    while (i < rawLines.length && rawLines[i].trim() && !/^(#|[-*]\s|\d+\.\s|```|\||>|\*\*)/.test(rawLines[i].trim())) {
      paraLines.push(rawLines[i].trim());
      i += 1;
    }
    if (blocks.length <= 3) {
      const joined = paraLines.join(" ");
      const firstSentence = joined.split(/(?<=[.!?])\s+/)[0] ?? joined;
      if (firstSentence.length <= 200) {
        blocks.push({ kind: "para", text: firstSentence, priority: 3 });
      }
    }
  }
  const chosen = [];
  let usedBytes = 0;
  for (let idx = 0; idx < blocks.length; idx++) {
    const b = blocks[idx];
    if (usedBytes > bodyBudgetBytes * 0.65 && b.priority < 3) {
      continue;
    }
    const separator = chosen.length === 0 ? "" : b.kind.startsWith("h") ? "\n\n" : "\n";
    const candidateBytes = Buffer.byteLength(separator + b.text, "utf8");
    if (usedBytes + candidateBytes > bodyBudgetBytes) {
      break;
    }
    chosen.push(b);
    usedBytes += candidateBytes;
  }
  while (chosen.length > 1 && (chosen[chosen.length - 1].kind === "h2" || chosen[chosen.length - 1].kind === "h3")) {
    chosen.pop();
  }
  let assembledBody = "";
  for (const b of chosen) {
    if (!assembledBody) {
      assembledBody = b.text;
    } else if (b.kind === "h1" || b.kind === "h2" || b.kind === "h3" || b.kind === "table" || b.kind === "code") {
      assembledBody += `

${b.text}`;
    } else {
      assembledBody += `
${b.text}`;
    }
  }
  const slimmedSkillMd = `${header}${assembledBody.trim()}
${footer}`;
  const slimmedBytes = Buffer.byteLength(slimmedSkillMd, "utf8");
  return {
    slimmedSkillMd,
    fullGuideMd: fullAdaptedMd,
    conciseDescription,
    originalBytes,
    slimmedBytes,
    wasSlimmed: true
  };
}

// src/skills/github-fetcher.ts
import path5 from "node:path";
var MAX_FILES_PER_SKILL = 40;
var MAX_FILE_BYTES = 3e5;
var DEFAULT_FETCH_TIMEOUT_MS = 15e3;
var GITHUB_NAME_RE = /^[A-Za-z0-9_.-]+$/;
var IGNORED_PATH_SEGMENTS = /* @__PURE__ */ new Set([".git", "node_modules"]);
function validateGitHubName(value, label) {
  if (!value || !GITHUB_NAME_RE.test(value) || value === "." || value === ".." || value.includes("..")) {
    throw new Error(`Invalid GitHub ${label} "${value}".`);
  }
  return value;
}
function validateGitHubRef(ref) {
  if (!ref || /[\s\0\\?#%@:]/.test(ref) || ref.startsWith("/") || ref.endsWith("/") || ref.startsWith("-") || ref.includes("..") || ref.includes("//")) {
    throw new Error(`Invalid GitHub ref "${ref}".`);
  }
  return ref;
}
function validateSubpath(raw) {
  if (!raw) return void 0;
  if (/[\0\\?#%]/.test(raw)) {
    throw new Error(`Invalid GitHub subpath "${raw}".`);
  }
  const trimmed = raw.replace(/^\/+|\/+$/g, "");
  if (!trimmed) return void 0;
  const segments = trimmed.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      throw new Error(`Invalid GitHub subpath "${raw}": path traversal segments are not allowed.`);
    }
  }
  return segments.join("/");
}
function isIgnoredBlobPath(blobPath) {
  const segments = blobPath.split("/");
  return segments.some(
    (seg) => !seg || seg === "." || seg === ".." || IGNORED_PATH_SEGMENTS.has(seg)
  );
}
function parseGitHubRepoSpec(input) {
  const trimmed = input.trim();
  if (!trimmed || /[\0\\]/.test(trimmed)) {
    throw new Error(
      `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`
    );
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const rawPathMatch = trimmed.match(/^https?:\/\/[^/?#]+(\/[^?#]*)?/i);
    const rawPath = rawPathMatch?.[1] ?? "";
    if (rawPath.includes("%")) {
      throw new Error(`Invalid GitHub repository URL "${input}": percent-encoded paths are not allowed.`);
    }
    const rawSegments = rawPath.split("/").filter((s) => s.length > 0);
    if (rawSegments.some((s) => s === "." || s === "..")) {
      throw new Error(
        `Invalid GitHub repository URL "${input}": path traversal segments are not allowed.`
      );
    }
    let parsedUrl;
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      throw new Error(`Invalid GitHub repository URL "${input}".`);
    }
    const host = parsedUrl.hostname.toLowerCase();
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:" || host !== "github.com" && host !== "www.github.com" || parsedUrl.port !== "" || parsedUrl.username !== "" || parsedUrl.password !== "") {
      throw new Error(
        `Invalid GitHub repository URL "${input}". Only github.com URLs without credentials are supported.`
      );
    }
    if (parsedUrl.search || parsedUrl.hash) {
      throw new Error(
        `Invalid GitHub repository URL "${input}": query strings and fragments are not allowed.`
      );
    }
    const segments = parsedUrl.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    if (segments.length < 2) {
      throw new Error(
        `Invalid GitHub repository URL "${input}". Expected https://github.com/owner/repo.`
      );
    }
    const owner = validateGitHubName(segments[0], "owner");
    const rawRepo = segments.length === 2 ? segments[1].replace(/\.git$/i, "") : segments[1];
    const repo = validateGitHubName(rawRepo, "repo");
    if (segments.length === 2) {
      return { owner, repo, ref: void 0, subpath: void 0 };
    }
    const mode = segments[2].toLowerCase();
    if ((mode === "tree" || mode === "blob") && segments.length >= 4) {
      const ref = validateGitHubRef(segments[3]);
      const rest = segments.slice(4);
      if (rest.length > 0 && rest[rest.length - 1].toLowerCase() === "skill.md") {
        rest.pop();
      }
      const subpath = rest.length > 0 ? validateSubpath(rest.join("/")) : void 0;
      return { owner, repo, ref, subpath };
    }
    throw new Error(
      `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`
    );
  }
  if (!trimmed.includes("://") && !/[?#%]/.test(trimmed)) {
    const withoutTrailingSlash = trimmed.replace(/\/+$/, "");
    const shortMatch = withoutTrailingSlash.match(
      /^([^/\s@:]+)\/([^/\s@:]+)(?:@([^:\s]+))?(?::(.+))?$/
    );
    if (shortMatch) {
      const owner = validateGitHubName(shortMatch[1], "owner");
      const repo = validateGitHubName(shortMatch[2].replace(/\.git$/i, ""), "repo");
      const ref = shortMatch[3] ? validateGitHubRef(shortMatch[3]) : void 0;
      let rawSubpath = shortMatch[4];
      if (rawSubpath) {
        const stripped = rawSubpath.replace(/^\/+|\/+$/g, "");
        if (stripped.toLowerCase() === "skill.md") {
          rawSubpath = "";
        } else if (stripped.toLowerCase().endsWith("/skill.md")) {
          rawSubpath = stripped.slice(0, -"/skill.md".length);
        }
      }
      const subpath = rawSubpath ? validateSubpath(rawSubpath) : void 0;
      return { owner, repo, ref, subpath };
    }
  }
  throw new Error(
    `Invalid GitHub repository specifier "${input}". Use "owner/repo" or "https://github.com/owner/repo(/tree/branch/skills/name)".`
  );
}
function getGitHubToken() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  return token && token.trim() ? token.trim() : null;
}
function githubHeaders(accept = "application/vnd.github+json") {
  const headers = {
    Accept: accept,
    "User-Agent": "ai-dev-crew-skill-manager/1.0"
  };
  const token = getGitHubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}
function githubRawHeaders() {
  const headers = {
    "User-Agent": "ai-dev-crew-skill-manager/1.0"
  };
  const token = getGitHubToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}
async function fetchJson(url, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const res = await fetch(url, {
    headers: githubHeaders(),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    throw new Error(`GitHub API request failed (${res.status} ${res.statusText}): ${url}`);
  }
  return await res.json();
}
async function fetchRawFileContent(owner, repo, commitSha, blobPath, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const encodedPath = blobPath.split("/").map(encodeURIComponent).join("/");
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(commitSha)}/${encodedPath}`;
  const rawRes = await fetch(rawUrl, {
    headers: githubRawHeaders(),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (rawRes.ok) {
    return await rawRes.text();
  }
  if (getGitHubToken() && (rawRes.status === 401 || rawRes.status === 403 || rawRes.status === 404)) {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(commitSha)}`;
    const apiRes = await fetch(apiUrl, {
      headers: githubHeaders("application/vnd.github.raw+json"),
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (apiRes.ok) {
      return await apiRes.text();
    }
  }
  return null;
}
async function getGitHubHeadInfo(spec, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS) {
  const owner = validateGitHubName(spec.owner, "owner");
  const repo = validateGitHubName(spec.repo, "repo");
  const requestedRef = spec.ref ? validateGitHubRef(spec.ref) : void 0;
  const info = await fetchJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    timeoutMs
  );
  const ref = requestedRef || info.default_branch || "main";
  const commit = await fetchJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(ref)}`,
    timeoutMs
  );
  return {
    repoFullName: info.full_name,
    ref,
    commitSha: commit.sha,
    stars: typeof info.stargazers_count === "number" ? info.stargazers_count : null,
    license: info.license?.spdx_id ?? null
  };
}
async function fetchGitHubSkills(repoUrl, options) {
  const spec = parseGitHubRepoSpec(repoUrl);
  if (options?.ref) spec.ref = validateGitHubRef(options.ref);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
  const head = await getGitHubHeadInfo(spec, timeoutMs);
  const treeRes = await fetchJson(
    `https://api.github.com/repos/${encodeURIComponent(spec.owner)}/${encodeURIComponent(spec.repo)}/git/trees/${encodeURIComponent(head.commitSha)}?recursive=1`,
    timeoutMs
  );
  const blobs = (treeRes.tree || []).filter(
    (e) => e.type === "blob" && !isIgnoredBlobPath(e.path)
  );
  const allSkillDirs = [
    ...new Set(
      blobs.filter((b) => path5.posix.basename(b.path).toLowerCase() === "skill.md").map((b) => {
        const dir = path5.posix.dirname(b.path);
        return dir === "." ? "" : dir;
      })
    )
  ];
  let skillDirs = [...allSkillDirs];
  if (spec.subpath) {
    const prefix = spec.subpath.replace(/^\/+|\/+$/g, "");
    skillDirs = skillDirs.filter((d) => d === prefix || d.startsWith(`${prefix}/`));
  }
  if (options?.skillPaths && options.skillPaths.length > 0) {
    const wanted = new Set(
      options.skillPaths.map((s) => {
        const cleaned = s.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").toLowerCase();
        return cleaned === "." || cleaned === "./" ? "" : cleaned;
      })
    );
    skillDirs = skillDirs.filter((d) => {
      const normalizedDir = d.toLowerCase();
      if (wanted.has(normalizedDir)) return true;
      const folder = path5.posix.basename(d || spec.repo).toLowerCase();
      return wanted.has(folder);
    });
  }
  const limit = options?.maxSkills ?? 15;
  skillDirs = skillDirs.slice(0, limit);
  if (skillDirs.length === 0) {
    throw new Error(
      `No SKILL.md files found in ${head.repoFullName}@${head.ref}${spec.subpath ? ` under "${spec.subpath}"` : ""}.`
    );
  }
  const results = [];
  for (const dir of skillDirs) {
    const prefix = dir ? `${dir}/` : "";
    const nestedSkillPrefixes = allSkillDirs.filter((other) => {
      if (other === dir || other === "") return false;
      return dir === "" ? true : other.startsWith(prefix);
    }).map((other) => `${other}/`);
    const matchingBlobs = blobs.filter((b) => {
      if (dir !== "" && !b.path.startsWith(prefix)) return false;
      if (nestedSkillPrefixes.some((nested) => b.path.startsWith(nested))) return false;
      return (b.size ?? 0) <= MAX_FILE_BYTES;
    }).sort((a, b) => {
      const aRel = (dir ? a.path.slice(prefix.length) : a.path).toLowerCase();
      const bRel = (dir ? b.path.slice(prefix.length) : b.path).toLowerCase();
      if (aRel === "skill.md" && bRel !== "skill.md") return -1;
      if (bRel === "skill.md" && aRel !== "skill.md") return 1;
      return aRel.localeCompare(bRel);
    }).slice(0, MAX_FILES_PER_SKILL);
    const files = [];
    for (const blob of matchingBlobs) {
      const content = await fetchRawFileContent(
        spec.owner,
        spec.repo,
        head.commitSha,
        blob.path,
        timeoutMs
      );
      if (content === null) continue;
      const relPath = dir ? blob.path.slice(prefix.length) : blob.path;
      files.push({ relPath, content });
    }
    const folderName = dir ? path5.posix.basename(dir) : spec.repo;
    results.push({
      skillDirPath: dir || ".",
      folderName,
      files,
      commitSha: head.commitSha,
      ref: head.ref,
      repoFullName: head.repoFullName,
      url: dir ? `https://github.com/${head.repoFullName}/tree/${head.ref}/${dir}` : `https://github.com/${head.repoFullName}`,
      license: head.license,
      stars: head.stars
    });
  }
  return results;
}

// src/skills/skill-manager.ts
function isPathStrictlyInside(realParent, realChild) {
  const rel = path6.relative(realParent, realChild);
  if (!rel || path6.isAbsolute(rel)) return false;
  const firstSegment = rel.split(/[\\/]/)[0];
  return firstSegment !== "..";
}
function writeFilesSafe(baseDir, files) {
  const resolvedBase = path6.resolve(baseDir);
  const baseWithSep = resolvedBase.endsWith(path6.sep) ? resolvedBase : resolvedBase + path6.sep;
  fs5.mkdirSync(resolvedBase, { recursive: true });
  for (const file of files) {
    const raw = file.relPath;
    if (!raw || raw.includes("\0")) continue;
    if (path6.isAbsolute(raw) || raw.startsWith("/") || raw.startsWith("\\") || /^[A-Za-z]:/.test(raw)) {
      continue;
    }
    const segments = raw.split(/[\\/]/);
    if (segments.length === 0 || segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
      continue;
    }
    const cleanRel = segments.join("/");
    const target = path6.resolve(resolvedBase, cleanRel);
    if (!target.startsWith(baseWithSep)) continue;
    fs5.mkdirSync(path6.dirname(target), { recursive: true });
    fs5.writeFileSync(target, file.content, "utf8");
  }
}
function readLocalDirRecursive(rootDir, currentDir = rootDir, realRoot = fs5.realpathSync(rootDir)) {
  const results = [];
  for (const entry of fs5.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path6.join(currentDir, entry.name);
    let lstat;
    try {
      lstat = fs5.lstatSync(full);
    } catch {
      continue;
    }
    if (entry.isSymbolicLink() || lstat.isSymbolicLink()) {
      continue;
    }
    let realFull;
    try {
      realFull = fs5.realpathSync(full);
    } catch {
      continue;
    }
    if (!isPathStrictlyInside(realRoot, realFull)) {
      continue;
    }
    if (lstat.isDirectory()) {
      results.push(...readLocalDirRecursive(rootDir, full, realRoot));
    } else if (lstat.isFile()) {
      if (lstat.size > 3e5) continue;
      const relPath = path6.relative(rootDir, full).replace(/\\/g, "/");
      results.push({ relPath, content: fs5.readFileSync(full, "utf8") });
    }
  }
  return results;
}
function copyDirClean(src, dest) {
  if (fs5.existsSync(dest)) {
    fs5.rmSync(dest, { recursive: true, force: true });
  }
  fs5.mkdirSync(dest, { recursive: true });
  for (const entry of fs5.readdirSync(src, { withFileTypes: true })) {
    const s = path6.join(src, entry.name);
    const d = path6.join(dest, entry.name);
    let lstat;
    try {
      lstat = fs5.lstatSync(s);
    } catch {
      continue;
    }
    if (entry.isSymbolicLink() || lstat.isSymbolicLink()) continue;
    if (lstat.isDirectory()) copyDirClean(s, d);
    else if (lstat.isFile()) fs5.copyFileSync(s, d);
  }
}
var SkillManager = class {
  registryDir;
  registryPath;
  originalsRoot;
  adaptedRoot;
  pluginSkillsDir;
  extraAgentCheck;
  constructor(dataDir, pluginRoot, extraAgentCheck) {
    this.registryDir = path6.join(path6.resolve(dataDir), "skills-registry");
    this.registryPath = path6.join(this.registryDir, "registry.json");
    this.originalsRoot = path6.join(this.registryDir, "originals");
    this.adaptedRoot = path6.join(this.registryDir, "adapted");
    this.pluginSkillsDir = pluginRoot ? path6.join(path6.resolve(pluginRoot), "skills") : null;
    this.extraAgentCheck = extraAgentCheck;
  }
  isValidAgentId(id) {
    return id === "all" || AGENT_ID_SET.has(id) || Boolean(this.extraAgentCheck?.(id));
  }
  loadRegistry() {
    return readJsonSafe(this.registryPath, {
      schemaVersion: 1,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      skills: []
    });
  }
  saveRegistry(reg) {
    fs5.mkdirSync(this.registryDir, { recursive: true });
    reg.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    atomicWriteJson(this.registryPath, reg);
  }
  syncActiveSkillFolder(record) {
    if (!this.pluginSkillsDir) return null;
    const activeDir = path6.join(this.pluginSkillsDir, `ext-${record.id}`);
    if (!record.enabled || record.compatibility === "incompatible") {
      try {
        if (fs5.existsSync(activeDir)) {
          fs5.rmSync(activeDir, { recursive: true, force: true });
        }
      } catch {
      }
      return null;
    }
    try {
      copyDirClean(record.paths.adaptedDir, activeDir);
      return activeDir;
    } catch {
      return null;
    }
  }
  persistAnalyzedSkill(params) {
    const analyzed = analyzeAndAdaptSkill(params.folderName, params.files);
    const reg = this.loadRegistry();
    const existingById = reg.skills.find((s) => s.id === analyzed.id);
    const existingByHash = reg.skills.find((s) => s.contentHash === analyzed.contentHash);
    if (!params.overwriteExisting) {
      if (existingById) {
        return {
          record: null,
          duplicate: {
            skillId: analyzed.id,
            duplicateOf: existingById.id,
            reason: "same_id"
          }
        };
      }
      if (existingByHash) {
        return {
          record: null,
          duplicate: {
            skillId: analyzed.id,
            duplicateOf: existingByHash.id,
            reason: "same_content_hash"
          }
        };
      }
    }
    const originalDir = path6.join(this.originalsRoot, analyzed.id);
    if (fs5.existsSync(originalDir)) fs5.rmSync(originalDir, { recursive: true, force: true });
    writeFilesSafe(originalDir, params.files);
    const adaptedDir = path6.join(this.adaptedRoot, analyzed.id);
    if (fs5.existsSync(adaptedDir)) fs5.rmSync(adaptedDir, { recursive: true, force: true });
    fs5.mkdirSync(adaptedDir, { recursive: true });
    writeFilesSafe(adaptedDir, analyzed.safeSupportFiles);
    let activeDescription = analyzed.description;
    let slimmingMeta;
    if (analyzed.adaptedSkillMd) {
      const shouldSlim = params.slimByDefault ?? true;
      if (shouldSlim) {
        const distilled = distillSkillMarkdown(analyzed.adaptedSkillMd, {
          skillNameOverride: `ext-${analyzed.id}`
        });
        const refsDir = path6.join(adaptedDir, "references");
        fs5.mkdirSync(refsDir, { recursive: true });
        fs5.writeFileSync(path6.join(refsDir, "full-guide.md"), distilled.fullGuideMd, "utf8");
        fs5.writeFileSync(path6.join(adaptedDir, "SKILL.md"), distilled.slimmedSkillMd, "utf8");
        activeDescription = distilled.conciseDescription;
        slimmingMeta = {
          isSlimmed: distilled.wasSlimmed,
          originalSkillBytes: distilled.originalBytes,
          activeSkillBytes: distilled.slimmedBytes,
          hasFullGuideRef: true,
          autoDisabledByProject: false
        };
      } else {
        const bytes = Buffer.byteLength(analyzed.adaptedSkillMd, "utf8");
        fs5.writeFileSync(path6.join(adaptedDir, "SKILL.md"), analyzed.adaptedSkillMd, "utf8");
        slimmingMeta = {
          isSlimmed: false,
          originalSkillBytes: bytes,
          activeSkillBytes: bytes,
          hasFullGuideRef: false,
          autoDisabledByProject: false
        };
      }
    }
    fs5.writeFileSync(
      path6.join(adaptedDir, "COMPATIBILITY_REPORT.md"),
      analyzed.compatibilityReportMd,
      "utf8"
    );
    const validatedAgents = [
      ...new Set(
        (params.assignToAgents ?? []).map((a) => a === "all" ? "all" : resolveAgentId(a)).filter((a) => this.isValidAgentId(a))
      )
    ];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const versionLabel = params.source.commitSha ? `git-${params.source.commitSha.slice(0, 7)}` : `v1-${analyzed.contentHash.slice(0, 7)}`;
    const prev = existingById;
    const enabled = analyzed.compatibility === "incompatible" ? false : params.enableByDefault ?? prev?.enabled ?? true;
    const record = {
      id: analyzed.id,
      originalName: analyzed.originalName,
      displayName: analyzed.displayName,
      description: activeDescription,
      contentHash: analyzed.contentHash,
      source: params.source,
      version: {
        current: versionLabel,
        latestAvailableSha: params.source.commitSha,
        updateAvailable: false,
        importedAt: prev?.version.importedAt ?? now,
        updatedAt: now,
        history: [
          ...prev?.version.history ?? [],
          {
            version: versionLabel,
            commitSha: params.source.commitSha,
            timestamp: now,
            note: prev ? "Updated and re-analyzed" : "Initial import and compatibility analysis"
          }
        ]
      },
      enabled,
      assignedAgents: validatedAgents.length > 0 ? validatedAgents : prev?.assignedAgents ?? [],
      compatibility: analyzed.compatibility,
      analysis: {
        totalFiles: params.files.length,
        scripts: analyzed.scripts,
        references: analyzed.references,
        dependencies: analyzed.dependencies,
        detectedClaudeFeatures: analyzed.detectedClaudeFeatures,
        unsupportedFeatures: analyzed.unsupportedFeatures
      },
      adaptations: analyzed.adaptations,
      securityWarnings: analyzed.securityWarnings,
      // Security invariant: always reset approvals if content changed
      approvals: {
        scriptExecutionApproved: prev && prev.contentHash === analyzed.contentHash ? prev.approvals.scriptExecutionApproved : false,
        dependencyInstallApproved: prev && prev.contentHash === analyzed.contentHash ? prev.approvals.dependencyInstallApproved : false,
        approvalIds: prev?.approvals.approvalIds ?? []
      },
      paths: {
        originalDir,
        adaptedDir,
        activePluginSkillDir: null
      },
      ...slimmingMeta ? { slimming: slimmingMeta } : {}
    };
    record.paths.activePluginSkillDir = this.syncActiveSkillFolder(record);
    const idx = reg.skills.findIndex((s) => s.id === record.id);
    if (idx >= 0) reg.skills[idx] = record;
    else reg.skills.push(record);
    this.saveRegistry(reg);
    return { record, duplicate: null };
  }
  async importFromGitHub(input) {
    const discovered = await fetchGitHubSkills(input.repoUrl, {
      ref: input.ref,
      skillPaths: input.skillPaths,
      maxSkills: input.maxSkills
    });
    const imported = [];
    const duplicates = [];
    for (const item of discovered) {
      const outcome = this.persistAnalyzedSkill({
        folderName: item.folderName,
        files: item.files,
        source: {
          type: "github",
          repo: item.repoFullName,
          ref: item.ref,
          commitSha: item.commitSha,
          pathInRepo: item.skillDirPath,
          url: item.url,
          license: item.license,
          stars: item.stars
        },
        assignToAgents: input.assignToAgents,
        enableByDefault: input.enableByDefault,
        overwriteExisting: input.overwriteExisting
      });
      if (outcome.record) imported.push(outcome.record);
      if (outcome.duplicate) duplicates.push(outcome.duplicate);
    }
    return {
      imported,
      duplicates,
      report: this.getReport(duplicates)
    };
  }
  importFromLocalDir(input) {
    const resolved = path6.resolve(input.skillDir);
    if (!fs5.existsSync(resolved) || !fs5.statSync(resolved).isDirectory()) {
      throw new Error(`Local skill directory not found: ${resolved}`);
    }
    const files = readLocalDirRecursive(resolved);
    const folderName = path6.basename(resolved);
    const outcome = this.persistAnalyzedSkill({
      folderName,
      files,
      source: {
        type: "local",
        repo: null,
        ref: null,
        commitSha: null,
        pathInRepo: resolved,
        url: null,
        license: null,
        stars: null
      },
      assignToAgents: input.assignToAgents,
      enableByDefault: input.enableByDefault,
      overwriteExisting: input.overwriteExisting
    });
    const imported = outcome.record ? [outcome.record] : [];
    const duplicates = outcome.duplicate ? [outcome.duplicate] : [];
    return {
      imported,
      duplicates,
      report: this.getReport(duplicates)
    };
  }
  listSkills() {
    return this.loadRegistry().skills;
  }
  getSkill(skillId) {
    return this.loadRegistry().skills.find((s) => s.id === skillId);
  }
  assignSkill(input) {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === input.skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${input.skillId}`);
    const normalizedIds = input.agentIds.map((id) => id === "all" ? "all" : resolveAgentId(id));
    for (const id of normalizedIds) {
      if (!this.isValidAgentId(id)) {
        throw new Error(`Unknown agent ID: ${id}`);
      }
    }
    const mode = input.mode ?? "replace";
    if (mode === "replace") {
      skill.assignedAgents = [...new Set(normalizedIds)];
    } else if (mode === "add") {
      skill.assignedAgents = [.../* @__PURE__ */ new Set([...skill.assignedAgents, ...normalizedIds])];
    } else {
      const toRemove = new Set(normalizedIds);
      skill.assignedAgents = skill.assignedAgents.filter((a) => !toRemove.has(a));
    }
    this.saveRegistry(reg);
    return skill;
  }
  setSkillEnabled(skillId, enabled) {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${skillId}`);
    if (enabled && skill.compatibility === "incompatible") {
      throw new Error(
        `Skill "${skillId}" is marked INCOMPATIBLE (${skill.analysis.unsupportedFeatures.join("; ")}) and cannot be enabled without resolving incompatibilities or critical security warnings.`
      );
    }
    skill.enabled = enabled;
    if (skill.slimming) {
      skill.slimming.autoDisabledByProject = false;
    }
    skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    this.saveRegistry(reg);
    return skill;
  }
  /**
   * Non-destructively slims a single skill (`SKILL.md <= ~3 KB` + concise frontmatter
   * description) while archiving the full adapted guide in `references/full-guide.md`.
   */
  slimSkill(skillId) {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found in registry: ${skillId}`);
    const adaptedSkillPath = path6.join(skill.paths.adaptedDir, "SKILL.md");
    const fullGuidePath = path6.join(skill.paths.adaptedDir, "references", "full-guide.md");
    let fullSourceMd = "";
    if (fs5.existsSync(fullGuidePath)) {
      fullSourceMd = fs5.readFileSync(fullGuidePath, "utf8");
    } else if (fs5.existsSync(adaptedSkillPath)) {
      fullSourceMd = fs5.readFileSync(adaptedSkillPath, "utf8");
      fs5.mkdirSync(path6.dirname(fullGuidePath), { recursive: true });
      fs5.writeFileSync(fullGuidePath, fullSourceMd, "utf8");
    } else {
      throw new Error(`Adapted SKILL.md not found for skill "${skillId}" at ${adaptedSkillPath}`);
    }
    const distilled = distillSkillMarkdown(fullSourceMd, {
      skillNameOverride: `ext-${skill.id}`
    });
    fs5.writeFileSync(adaptedSkillPath, distilled.slimmedSkillMd, "utf8");
    skill.description = distilled.conciseDescription;
    skill.slimming = {
      isSlimmed: distilled.wasSlimmed,
      originalSkillBytes: distilled.originalBytes,
      activeSkillBytes: distilled.slimmedBytes,
      hasFullGuideRef: true,
      autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false
    };
    skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    this.saveRegistry(reg);
    return skill;
  }
  slimAllSkills() {
    const reg = this.loadRegistry();
    let slimmedCount = 0;
    let bytesBefore = 0;
    let bytesAfter = 0;
    for (const skill of reg.skills) {
      if (skill.compatibility === "incompatible") continue;
      const adaptedSkillPath = path6.join(skill.paths.adaptedDir, "SKILL.md");
      const fullGuidePath = path6.join(skill.paths.adaptedDir, "references", "full-guide.md");
      let fullSourceMd = "";
      if (fs5.existsSync(fullGuidePath)) {
        fullSourceMd = fs5.readFileSync(fullGuidePath, "utf8");
      } else if (fs5.existsSync(adaptedSkillPath)) {
        fullSourceMd = fs5.readFileSync(adaptedSkillPath, "utf8");
        fs5.mkdirSync(path6.dirname(fullGuidePath), { recursive: true });
        fs5.writeFileSync(fullGuidePath, fullSourceMd, "utf8");
      } else {
        continue;
      }
      const distilled = distillSkillMarkdown(fullSourceMd, {
        skillNameOverride: `ext-${skill.id}`
      });
      fs5.writeFileSync(adaptedSkillPath, distilled.slimmedSkillMd, "utf8");
      bytesBefore += distilled.originalBytes;
      bytesAfter += distilled.slimmedBytes;
      if (distilled.wasSlimmed) slimmedCount += 1;
      skill.description = distilled.conciseDescription;
      skill.slimming = {
        isSlimmed: distilled.wasSlimmed,
        originalSkillBytes: distilled.originalBytes,
        activeSkillBytes: distilled.slimmedBytes,
        hasFullGuideRef: true,
        autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false
      };
      skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
    }
    this.saveRegistry(reg);
    return { slimmedCount, bytesBefore, bytesAfter, skills: reg.skills };
  }
  restoreFullSkills(skillId) {
    const reg = this.loadRegistry();
    let restoredCount = 0;
    for (const skill of reg.skills) {
      if (skillId && skill.id !== skillId) continue;
      const adaptedSkillPath = path6.join(skill.paths.adaptedDir, "SKILL.md");
      const fullGuidePath = path6.join(skill.paths.adaptedDir, "references", "full-guide.md");
      if (!fs5.existsSync(fullGuidePath)) continue;
      const fullMd = fs5.readFileSync(fullGuidePath, "utf8");
      fs5.writeFileSync(adaptedSkillPath, fullMd, "utf8");
      const parsed = parseYamlFrontmatter(fullMd);
      if (typeof parsed.fields.description === "string" && parsed.fields.description.trim()) {
        skill.description = parsed.fields.description.trim().replace(/^["']+|["']+$/g, "");
      }
      const fullBytes = Buffer.byteLength(fullMd, "utf8");
      skill.slimming = {
        isSlimmed: false,
        originalSkillBytes: fullBytes,
        activeSkillBytes: fullBytes,
        hasFullGuideRef: true,
        autoDisabledByProject: skill.slimming?.autoDisabledByProject ?? false
      };
      skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
      restoredCount += 1;
    }
    this.saveRegistry(reg);
    return { restoredCount, skills: reg.skills };
  }
  /**
   * Automatically prunes unrelated imported `ext-*` skills for the active project stack
   * so Antigravity only injects relevant `<skills>` metadata per turn.
   */
  syncSkillsForProject(params) {
    const reg = this.loadRegistry();
    const enabledIds = [];
    const autoDisabledIds = [];
    for (const skill of reg.skills) {
      if (skill.compatibility === "incompatible") continue;
      const relevant = isSkillRelevantForProject({
        skillId: skill.id,
        assignedAgents: skill.assignedAgents,
        projectType: params.projectType,
        activeAgentIds: params.activeAgentIds,
        ideaText: params.ideaText
      });
      if (!skill.slimming) {
        const adaptedSkillPath = path6.join(skill.paths.adaptedDir, "SKILL.md");
        const activeBytes = fs5.existsSync(adaptedSkillPath) ? fs5.statSync(adaptedSkillPath).size : 3e3;
        skill.slimming = {
          isSlimmed: false,
          originalSkillBytes: activeBytes,
          activeSkillBytes: activeBytes,
          hasFullGuideRef: fs5.existsSync(
            path6.join(skill.paths.adaptedDir, "references", "full-guide.md")
          ),
          autoDisabledByProject: false
        };
      }
      if (relevant) {
        if (!skill.enabled && skill.slimming.autoDisabledByProject) {
          skill.enabled = true;
          skill.slimming.autoDisabledByProject = false;
          skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        }
        if (skill.enabled) enabledIds.push(skill.id);
      } else if (skill.enabled) {
        skill.enabled = false;
        skill.slimming.autoDisabledByProject = true;
        skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        autoDisabledIds.push(skill.id);
      } else if (skill.slimming.autoDisabledByProject) {
        autoDisabledIds.push(skill.id);
      }
    }
    this.saveRegistry(reg);
    return { enabledIds, autoDisabledIds, skills: reg.skills };
  }
  restoreAutoPrunedSkills() {
    const reg = this.loadRegistry();
    const restoredIds = [];
    for (const skill of reg.skills) {
      if (skill.compatibility === "incompatible") continue;
      if (!skill.enabled && skill.slimming?.autoDisabledByProject) {
        skill.enabled = true;
        skill.slimming.autoDisabledByProject = false;
        skill.paths.activePluginSkillDir = this.syncActiveSkillFolder(skill);
        restoredIds.push(skill.id);
      }
    }
    this.saveRegistry(reg);
    return { restoredIds, skills: reg.skills };
  }
  getSkillsForAgent(agentId) {
    const resolved = resolveAgentId(agentId);
    return this.loadRegistry().skills.filter(
      (s) => s.enabled && s.compatibility !== "incompatible" && (s.assignedAgents.includes(resolved) || s.assignedAgents.includes(agentId) || s.assignedAgents.includes("all"))
    );
  }
  async checkForUpdates(skillId) {
    const reg = this.loadRegistry();
    const targets = reg.skills.filter(
      (s) => s.source.type === "github" && s.source.repo && (!skillId || s.id === skillId)
    );
    const results = [];
    for (const skill of targets) {
      const spec = parseGitHubRepoSpec(skill.source.repo);
      if (skill.source.ref) spec.ref = skill.source.ref;
      const head = await getGitHubHeadInfo(spec);
      const updateAvailable = head.commitSha !== skill.source.commitSha;
      skill.version.latestAvailableSha = head.commitSha;
      skill.version.updateAvailable = updateAvailable;
      results.push({
        skillId: skill.id,
        repo: skill.source.repo,
        currentSha: skill.source.commitSha,
        latestSha: head.commitSha,
        updateAvailable
      });
    }
    this.saveRegistry(reg);
    return results;
  }
  async updateSkill(skillId) {
    const existing = this.getSkill(skillId);
    if (!existing) throw new Error(`Skill not found: ${skillId}`);
    if (existing.source.type !== "github" || !existing.source.repo) {
      throw new Error(`Skill "${skillId}" is not a GitHub-sourced skill.`);
    }
    const rawPath = existing.source.pathInRepo?.trim();
    const isExplicitRoot = rawPath === "" || rawPath === "." || rawPath === "./" || rawPath === "/";
    const skillPaths = isExplicitRoot ? [""] : rawPath ? [rawPath] : ["", existing.originalName];
    const res = await this.importFromGitHub({
      repoUrl: existing.source.repo,
      ref: existing.source.ref ?? void 0,
      skillPaths,
      assignToAgents: existing.assignedAgents,
      enableByDefault: existing.enabled,
      overwriteExisting: true,
      maxSkills: 1
    });
    if (!res.imported[0]) {
      throw new Error(`Failed to re-import updated skill "${skillId}" from ${existing.source.repo}.`);
    }
    return res.imported[0];
  }
  recordSkillApproval(skillId, kind, approvalId) {
    const reg = this.loadRegistry();
    const skill = reg.skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Skill not found: ${skillId}`);
    if (kind === "script_execution") skill.approvals.scriptExecutionApproved = true;
    if (kind === "dependency_install") skill.approvals.dependencyInstallApproved = true;
    if (!skill.approvals.approvalIds.includes(approvalId)) {
      skill.approvals.approvalIds.push(approvalId);
    }
    this.saveRegistry(reg);
    return skill;
  }
  removeSkill(skillId) {
    const reg = this.loadRegistry();
    const idx = reg.skills.findIndex((s) => s.id === skillId);
    if (idx < 0) return false;
    const [removed] = reg.skills.splice(idx, 1);
    removed.enabled = false;
    this.syncActiveSkillFolder(removed);
    for (const dir of [removed.paths.originalDir, removed.paths.adaptedDir]) {
      try {
        if (fs5.existsSync(dir)) fs5.rmSync(dir, { recursive: true, force: true });
      } catch {
      }
    }
    this.saveRegistry(reg);
    return true;
  }
  getReport(extraDuplicates = []) {
    const skills = this.loadRegistry().skills;
    const compatible = skills.filter((s) => s.compatibility === "compatible");
    const partiallyCompatible = skills.filter((s) => s.compatibility === "partially_compatible");
    const incompatible = skills.filter((s) => s.compatibility === "incompatible");
    const securityWarnings = skills.flatMap(
      (s) => s.securityWarnings.map((warning) => ({ skillId: s.id, warning }))
    );
    const requiredAdaptations = skills.flatMap(
      (s) => s.adaptations.map((adaptation) => ({ skillId: s.id, adaptation }))
    );
    const duplicatesDetected = [...extraDuplicates];
    const hashFirstSeen = /* @__PURE__ */ new Map();
    for (const s of skills) {
      const prev = hashFirstSeen.get(s.contentHash);
      if (prev && prev !== s.id) {
        duplicatesDetected.push({
          skillId: s.id,
          duplicateOf: prev,
          reason: "same_content_hash"
        });
      } else {
        hashFirstSeen.set(s.contentHash, s.id);
      }
    }
    return {
      totalSkills: skills.length,
      enabledCount: skills.filter((s) => s.enabled).length,
      disabledCount: skills.filter((s) => !s.enabled).length,
      compatible,
      partiallyCompatible,
      incompatible,
      securityWarnings,
      requiredAdaptations,
      duplicatesDetected,
      registryPath: this.registryPath
    };
  }
};

// src/hooks/hook-runner.ts
var FILE_MUTATION_TOOLS = /* @__PURE__ */ new Set([
  "write_file",
  "edit_file",
  "write_to_file",
  "replace_file_content",
  "multi_replace_file_content"
]);
function isUsablePathArg(value) {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/\$\{[^}]*\}/.test(trimmed)) return false;
  return true;
}
function parseDataDirArg(argv = process.argv) {
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--data-dir=")) {
      const val = arg.slice("--data-dir=".length).trim();
      return isUsablePathArg(val) ? val : void 0;
    }
    if (arg === "--data-dir") {
      const next = argv[i + 1]?.trim();
      if (next && !next.startsWith("--") && isUsablePathArg(next)) {
        return next;
      }
      return void 0;
    }
  }
  return void 0;
}
function resolveWorkspace(payload) {
  const candidates = [
    ...payload.workspacePaths ?? [],
    ...payload.cwd ? [payload.cwd] : []
  ];
  for (const dir of candidates) {
    if (dir && fs6.existsSync(dir)) {
      return path7.resolve(dir);
    }
  }
  return null;
}
function getDataDir() {
  return parseDataDirArg() || (isUsablePathArg(process.env.PLUGIN_DATA) ? process.env.PLUGIN_DATA.trim() : void 0) || path7.join(os.homedir(), ".gemini", "antigravity", "plugin_data", "ai-dev-crew");
}
function extractCommandLine(args) {
  const candidates = [
    args.CommandLine,
    args.commandLine,
    args.command_line,
    args.command,
    args.Command,
    args.cmd,
    args.Cmd
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) {
      return c;
    }
  }
  return "";
}
function extractTargetFilePath(args) {
  const candidates = [
    args.Path,
    args.path,
    args.TargetFile,
    args.targetFile,
    args.target_file,
    args.filePath,
    args.FilePath,
    args.file_path
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) {
      return c.trim();
    }
  }
  return "";
}
function extractWriteContent(args) {
  const parts = [];
  const directKeys = [
    "Content",
    "content",
    "CodeContent",
    "codeContent",
    "Replacement",
    "replacement",
    "ReplacementContent",
    "replacementContent",
    "new_string",
    "newString"
  ];
  for (const key of directKeys) {
    const val = args[key];
    if (typeof val === "string" && val.length > 0) {
      parts.push(val);
    }
  }
  const arrayKeys = ["Edits", "edits", "ReplacementChunks", "replacementChunks"];
  for (const key of arrayKeys) {
    const arr = args[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (!item || typeof item !== "object") continue;
      const rec = item;
      for (const field of [
        "Replacement",
        "replacement",
        "ReplacementContent",
        "replacementContent",
        "new_string",
        "newString",
        "content",
        "Content"
      ]) {
        const val = rec[field];
        if (typeof val === "string" && val.length > 0) {
          parts.push(val);
        }
      }
    }
  }
  return parts.join("\n");
}
function safeAppendAudit(store, event) {
  if (!store) return;
  try {
    store.appendAudit(event);
  } catch {
  }
}
function extractImportedSkillIds(commandLine) {
  const ids = /* @__PURE__ */ new Set();
  const patterns = [
    /skills[\\/]ext-([a-z0-9][a-z0-9_-]*)/gi,
    /skills-registry[\\/](?:originals|adapted)[\\/]([a-z0-9][a-z0-9_-]*)/gi
  ];
  for (const re of patterns) {
    for (const m of commandLine.matchAll(re)) {
      if (m[1]) ids.add(m[1].toLowerCase());
    }
  }
  return [...ids];
}
function safeGetQuotaSummary(quotaGuard) {
  try {
    return quotaGuard.getSummary();
  } catch {
    const now = /* @__PURE__ */ new Date();
    return {
      state: {
        windowStartIso: now.toISOString(),
        windowDurationMinutes: 300,
        softWarningMinutes: 255,
        hardStopMinutes: 280,
        invocationCount: 0,
        toolCallCount: 0,
        rateLimitSignals: 0,
        lastRateLimitError: null,
        status: "ok",
        safeStopCheckpointId: null,
        updatedAt: now.toISOString()
      },
      elapsedMinutes: 0,
      remainingMinutes: 300,
      percentUsed: 0,
      safeResumeAfterIso: new Date(now.getTime() + 300 * 6e4).toISOString()
    };
  }
}
function handleHookPayload(payload, dataDirOverride) {
  const event = payload.hookEventName || "";
  const dataDir = dataDirOverride || getDataDir();
  const quotaGuard = new QuotaGuard(dataDir);
  const prefs = new PreferencesStore(dataDir).load();
  const workspace = resolveWorkspace(payload);
  const store = workspace ? new WorkspaceStore(workspace) : null;
  const hasProject = Boolean(store?.exists());
  if (event === "SessionStart") {
    if (!store || !hasProject) return {};
    const project = store.getProject();
    if (!project) return {};
    const checkpoints = store.getCheckpoints();
    const latestCp = checkpoints[0];
    const pendingApprovals = store.getApprovals().filter((a) => a.status === "pending");
    const quota = safeGetQuotaSummary(quotaGuard);
    const tokPrefs = new PreferencesStore(dataDir).loadTokenOptimization();
    const lines = [
      `[Helion Crew Auto-Resume] "${project.name}" P${project.currentPhase}/9 (${project.status}) | Perms:${prefs.profile} | Token:${tokPrefs.mode}/${tokPrefs.modelRouting} | 5h:${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m (${quota.state.status})`
    ];
    if (latestCp) {
      lines.push(`Checkpoint ${latestCp.id}: ${latestCp.completedSummary.slice(0, 140)}`);
    }
    if (pendingApprovals.length > 0) {
      lines.push(
        `Pending Approvals (${pendingApprovals.length}): ${pendingApprovals.map((a) => `${a.id}[${a.gateType}]`).join(", ")}`
      );
    }
    lines.push("Call `crew_get_resume_state` and `crew_open_dashboard` before starting tasks.");
    return {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: lines.join("\n")
          }
        }
      ]
    };
  }
  if (event === "PreToolUse") {
    const toolName = payload.toolCall?.name || "";
    const args = payload.toolCall?.args || {};
    const quota = safeGetQuotaSummary(quotaGuard);
    if ((quota.state.status === "safe_stop_required" || quota.state.status === "cooldown_paused") && (toolName === "invoke_subagent" || toolName === "run_workflow")) {
      if (store && hasProject) {
        safeAppendAudit(store, {
          category: "quota",
          agentId: "crew-atlas",
          summary: `Blocked ${toolName} due to 5-hour quota safe-stop (${quota.elapsedMinutes}m elapsed)`
        });
      }
      return {
        decision: "deny",
        reason: `5-Hour Quota Safe-Stop active (${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min, reset after ${quota.safeResumeAfterIso}). Save a verified checkpoint via crew_create_checkpoint and stop cleanly instead of starting new agents.`
      };
    }
    if (toolName === "run_command") {
      const cmd = extractCommandLine(args);
      const match = evaluateCommandSafety(cmd);
      if (match && match.severity === "deny") {
        if (store && hasProject) {
          safeAppendAudit(store, {
            category: "hook_safety",
            agentId: null,
            summary: `DENIED dangerous command [${match.ruleId}]: ${cmd.slice(0, 120)}`
          });
        }
        return {
          decision: "deny",
          reason: `AI Dev Crew Safety Guard (${match.ruleId}): ${match.reason}`
        };
      }
      if (prefs.confirmImportedSkillScripts && isImportedSkillScriptCommand(cmd)) {
        const targetSkillIds = extractImportedSkillIds(cmd);
        let approved = false;
        if (targetSkillIds.length > 0) {
          const skillManager = new SkillManager(dataDir);
          approved = targetSkillIds.every((skillId) => {
            const skill = skillManager.getSkill(skillId);
            if (skill) {
              return skill.compatibility !== "incompatible" && skill.approvals.scriptExecutionApproved === true;
            }
            return Boolean(
              store && hasProject && new ApprovalEngine(store).hasApprovedGate(
                "skill_script_execution",
                void 0,
                skillId
              )
            );
          });
        } else if (store && hasProject) {
          approved = new ApprovalEngine(store).hasApprovedGate(
            "skill_script_execution",
            void 0,
            cmd
          );
        }
        if (!approved) {
          if (store && hasProject) {
            safeAppendAudit(store, {
              category: "hook_safety",
              agentId: null,
              summary: `FORCE_ASK [skill-script-gate]: ${cmd.slice(0, 120)}`
            });
          }
          return {
            decision: "force_ask",
            reason: "AI Dev Crew Skill Security Guard: Executing an imported skill script requires explicit user approval (skill_script_execution gate)."
          };
        }
      }
      if (match) {
        const shouldPromptForGate = match.requiredGateType === "production_deployment" && prefs.confirmProductionDeploy || match.requiredGateType === "destructive_file_op" && prefs.confirmDestructiveGit || match.requiredGateType === "risky_dependency_install" && prefs.confirmRiskyDependencies;
        if (shouldPromptForGate) {
          let gateApproved = false;
          if (store && hasProject && match.requiredGateType) {
            gateApproved = new ApprovalEngine(store).hasApprovedGate(match.requiredGateType);
          }
          if (!gateApproved) {
            if (store && hasProject) {
              safeAppendAudit(store, {
                category: "hook_safety",
                agentId: null,
                summary: `FORCE_ASK [${match.ruleId}]: ${cmd.slice(0, 120)}`
              });
            }
            return {
              decision: "force_ask",
              reason: `AI Dev Crew Approval Guard (${match.ruleId}): ${match.reason}`
            };
          }
        }
      }
    }
    if (FILE_MUTATION_TOOLS.has(toolName)) {
      const rawTargetPath = extractTargetFilePath(args);
      const targetPath = rawTargetPath && workspace && !path7.isAbsolute(rawTargetPath) ? path7.resolve(workspace, rawTargetPath) : rawTargetPath;
      const content = extractWriteContent(args);
      const secretHit = detectSecretsInText(content);
      if (secretHit) {
        if (store && hasProject) {
          safeAppendAudit(store, {
            category: "hook_safety",
            agentId: null,
            summary: `DENIED secret write (${secretHit.label}) to ${targetPath}`
          });
        }
        return {
          decision: "deny",
          reason: `AI Dev Crew Security Guard: Detected potential ${secretHit.label} in write payload. Store secrets in environment variables, never in source files.`
        };
      }
      if (prefs.confirmSensitiveFiles && targetPath && isSensitiveFilePath(targetPath)) {
        return {
          decision: "force_ask",
          reason: `AI Dev Crew Security Guard: Modifying sensitive file (${path7.basename(targetPath)}) requires explicit user confirmation.`
        };
      }
      if (targetPath && isTestFilePath(targetPath)) {
        const weakHit = detectTestWeakeningPatterns(content);
        if (weakHit) {
          if (store && hasProject) {
            safeAppendAudit(store, {
              category: "hook_safety",
              agentId: typeof payload.agentId === "string" ? payload.agentId : null,
              summary: `DENIED test weakening (${weakHit.label}) in ${path7.basename(targetPath)}`
            });
          }
          return {
            decision: "deny",
            reason: `Helion Crew Test Integrity Guard (${weakHit.ruleId}): Detected ${weakHit.label} in ${path7.basename(targetPath)}. Fix the implementation instead of skipping or weakening assertions.`
          };
        }
        if (fs6.existsSync(targetPath)) {
          const explicitAgentId = typeof payload.agentId === "string" ? payload.agentId.trim() : "";
          if (explicitAgentId) {
            if (explicitAgentId !== "crew-tester") {
              if (store && hasProject) {
                safeAppendAudit(store, {
                  category: "hook_safety",
                  agentId: explicitAgentId,
                  summary: `TEST_TAMPER_GUARD: Non-tester agent (${explicitAgentId}) attempted edit to existing test file ${path7.basename(targetPath)}`
                });
              }
              return {
                decision: "force_ask",
                reason: `Helion Crew Test Integrity Guard: Existing Test-First suite (${path7.basename(targetPath)}) is owned by crew-tester. Agent "${explicitAgentId}" must fix production code rather than modifying existing tests without explicit approval. If the locked contract is impossible due to a technical limitation, call crew_request_contract_change instead.`
              };
            }
          } else if (store && hasProject) {
            const proj = store.getProject();
            const convId = payload.conversationId ?? null;
            const matchedConvAgent = proj && convId ? Object.values(proj.agents).find((a) => a.lastConversationId === convId) : void 0;
            const allowedByConvAgent = matchedConvAgent?.id === "crew-tester";
            const blockedByConvAgent = matchedConvAgent !== void 0 && matchedConvAgent.id !== "crew-tester" && matchedConvAgent.id !== "crew-atlas";
            const testerState = proj?.agents["crew-tester"];
            const anyNonTesterWorking = Boolean(
              proj && Object.entries(proj.agents).some(
                ([id, state]) => id !== "crew-tester" && state?.status === "working"
              )
            );
            if (!allowedByConvAgent && (blockedByConvAgent || anyNonTesterWorking && testerState?.status !== "working")) {
              safeAppendAudit(store, {
                category: "hook_safety",
                agentId: matchedConvAgent?.id ?? null,
                summary: `TEST_TAMPER_GUARD: Attempted edit to existing test file ${path7.basename(targetPath)} while crew-tester is not working`
              });
              return {
                decision: "force_ask",
                reason: `Helion Crew Test Integrity Guard: Existing Test-First suite (${path7.basename(targetPath)}) is owned by crew-tester. Coder agents must fix production code rather than modifying existing tests without explicit approval. If the locked contract is impossible due to a technical limitation, call crew_request_contract_change instead.`
              };
            }
          }
        }
      }
      if (targetPath && store && hasProject) {
        const activeOwnedTasks = store.getTasks().filter(
          (t) => (t.status === "in_progress" || t.status === "in_review") && Array.isArray(t.ownedFiles) && t.ownedFiles.length > 0
        );
        if (activeOwnedTasks.length > 0) {
          const explicitAgent = typeof payload.agentId === "string" && payload.agentId.trim().length > 0 ? resolveAgentId(payload.agentId.trim()) : null;
          let callerAgent = explicitAgent;
          if (!callerAgent && payload.conversationId) {
            const proj = store.getProject();
            const matched = proj ? Object.values(proj.agents).find(
              (a) => a.lastConversationId === payload.conversationId
            ) : void 0;
            if (matched) callerAgent = resolveAgentId(matched.id);
          }
          if (callerAgent && callerAgent !== "crew-atlas") {
            const lockOwner = findFileLockOwner(
              targetPath,
              activeOwnedTasks.map((t) => ({
                taskId: t.id,
                assignedAgent: resolveAgentId(t.assignedAgent),
                ownedFiles: t.ownedFiles
              })),
              workspace ?? void 0
            );
            if (lockOwner && lockOwner.assignedAgent !== callerAgent) {
              safeAppendAudit(store, {
                category: "hook_safety",
                agentId: callerAgent,
                summary: `FILE_OWNERSHIP_LOCK: Denied ${callerAgent} write to ${path7.basename(targetPath)} (locked by ${lockOwner.taskId} / ${lockOwner.assignedAgent})`
              });
              return {
                decision: "deny",
                reason: `Helion Crew File Ownership Lock: "${path7.basename(targetPath)}" matches locked pattern "${lockOwner.matchedPattern}" owned by active task ${lockOwner.taskId} (${lockOwner.assignedAgent}). Wait for ${lockOwner.assignedAgent} to complete or coordinate via crew_post_message instead of editing concurrently.`
              };
            }
          }
        }
      }
      const isOverwrite = args.Overwrite === true || args.overwrite === true;
      if (prefs.confirmFileOverwrites && (toolName === "write_file" || toolName === "write_to_file") && isOverwrite && targetPath && fs6.existsSync(targetPath) && !targetPath.includes(".ai-dev-crew") && !targetPath.includes("brain")) {
        let gateApproved = false;
        if (store && hasProject) {
          gateApproved = new ApprovalEngine(store).hasApprovedGate("destructive_file_op");
        }
        if (!gateApproved) {
          return {
            decision: "ask",
            reason: `AI Dev Crew Safety Guard: Overwriting existing file ${path7.basename(targetPath)} requires confirmation.`
          };
        }
      }
    }
    return { decision: "allow" };
  }
  if (event === "PostToolUse") {
    quotaGuard.recordToolCall();
    if (store && hasProject && payload.toolCall?.name) {
      const name = payload.toolCall.name;
      if (name !== "crew_ui_get_snapshot") {
        const toolRateLimitObserved = Boolean(payload.error && isRateLimitError(payload.error));
        safeAppendAudit(store, {
          category: payload.error ? "error" : "lifecycle",
          agentId: null,
          summary: `Tool ${name} ${payload.error ? `failed: ${payload.error.slice(0, 120)}` : "completed"}`,
          details: {
            stepIdx: payload.stepIdx ?? null,
            ...toolRateLimitObserved ? { toolRateLimitObserved: true } : {}
          }
        });
      }
    }
    return {};
  }
  if (event === "PreInvocation") {
    const quota = quotaGuard.recordInvocation();
    if (store && hasProject) {
      const project = store.getProject();
      const prevHealth = store.getContextHealth();
      const convId = payload.conversationId ?? null;
      const sameConv = prevHealth.conversationId === convId;
      const health = estimateContextHealth({
        conversationId: convId,
        transcriptPath: payload.transcriptPath,
        stepCount: (payload.initialNumSteps ?? 0) + (payload.invocationNum ?? 0),
        rolloverMode: project?.rolloverMode ?? "pause_and_prompt"
      });
      const lastNotifiedLevel = sameConv ? prevHealth.lastNotifiedLevel ?? "healthy" : "healthy";
      const lastNotifiedStepCount = sameConv ? prevHealth.lastNotifiedStepCount ?? 0 : 0;
      const lastNotifiedQuotaStatus = prevHealth.lastNotifiedQuotaStatus ?? "ok";
      health.lastNotifiedLevel = health.level === "healthy" ? "healthy" : lastNotifiedLevel;
      health.lastNotifiedStepCount = health.level === "healthy" ? 0 : lastNotifiedStepCount;
      health.lastNotifiedQuotaStatus = quota.state.status === "ok" ? "ok" : lastNotifiedQuotaStatus;
      if (quota.state.status === "cooldown_paused") {
        store.saveContextHealth(health);
        return {
          injectSteps: [
            {
              errorMessage: {
                userMessage: `Helion Crew paused safely at 5-hour quota endpoint (Checkpoint: ${quota.state.safeStopCheckpointId ?? "saved"}). Safe to resume after ${quota.safeResumeAfterIso} (or click "Sync / Reset 5h" in the Crew Dashboard).`
              }
            }
          ],
          terminationBehavior: "terminate"
        };
      }
      if (quota.state.status === "safe_stop_required") {
        const cpMgr = new ContextCheckpointManager(store);
        const cp = cpMgr.createCheckpoint({
          reason: "quota_5h_safe_stop",
          completedSummary: `Automatic 5-hour quota safe-stop triggered at ${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min (rate-limit signals: ${quota.state.rateLimitSignals}).`,
          resumeInstructions: "Resume from this verified checkpoint after the 5-hour rolling window resets. Call crew_get_resume_state first.",
          safeResumeAfterIso: quota.safeResumeAfterIso
        });
        quotaGuard.markSafeStopCompleted(cp.id);
        health.lastNotifiedQuotaStatus = "safe_stop_required";
        store.saveContextHealth(health);
        return {
          injectSteps: [
            {
              errorMessage: {
                userMessage: `[Helion Crew \u2014 5h Limit Auto-Safe-Stop]
Approaching 5-hour usage limit (${quota.elapsedMinutes}/${quota.state.windowDurationMinutes} min). Saved verified checkpoint ${cp.id} and halted cleanly.
Safe resume time: ${quota.safeResumeAfterIso}`
              }
            }
          ],
          terminationBehavior: "terminate"
        };
      }
      const warnings = [];
      if (quota.state.status === "warning" && lastNotifiedQuotaStatus !== "warning") {
        warnings.push(
          `[5h Quota Warning] ${quota.elapsedMinutes}/${quota.state.windowDurationMinutes}m elapsed (stop at ${quota.state.hardStopMinutes}m). Wrap up active step and checkpoint soon.`
        );
        health.lastNotifiedQuotaStatus = "warning";
      }
      if (health.level === "critical") {
        const stepsSinceLast = health.stepCount - lastNotifiedStepCount;
        if (lastNotifiedLevel !== "critical" || stepsSinceLast >= 15) {
          warnings.push(
            health.rolloverMode === "auto_new_conversation" ? `[CRITICAL CONTEXT ~${health.estimatedPercent}% est.] Finish atomic step, call crew_save_note + crew_create_checkpoint(reason="context_threshold"), and start a fresh rollover chat with .ai-dev-crew/handoff-brief.md.` : `[CRITICAL CONTEXT ~${health.estimatedPercent}% est.] Finish atomic step, call crew_create_checkpoint(reason="context_threshold"), pause, and ask user to run /compact or open a new chat.`
          );
          health.lastNotifiedLevel = "critical";
          health.lastNotifiedStepCount = health.stepCount;
        }
      } else if (health.level === "warning" && lastNotifiedLevel === "healthy") {
        warnings.push(
          `[Context Warning ~${health.estimatedPercent}% est.] Keep outputs brief, flush notes to .ai-dev-crew/notes/, rotate subagents, and checkpoint before 82%.`
        );
        health.lastNotifiedLevel = "warning";
        health.lastNotifiedStepCount = health.stepCount;
      }
      store.saveContextHealth(health);
      if (project && convId && health.transcriptBytes > 0) {
        const matchedSpecialist = Object.values(project.agents).find(
          (a) => a.id !== "crew-atlas" && a.lastConversationId === convId
        );
        const targetAgent = matchedSpecialist ?? project.agents["crew-atlas"];
        if (targetAgent) {
          targetAgent.lastConversationId = convId;
          targetAgent.transcriptBytes = health.transcriptBytes;
          targetAgent.estimatedTokensUsed = Math.max(1, Math.round(health.transcriptBytes / 4));
          targetAgent.tokenMetricSource = "transcript";
          const winTok = targetAgent.contextWindowTokens ?? 2e5;
          targetAgent.estimatedContextPercent = Math.min(
            100,
            Math.round(targetAgent.estimatedTokensUsed / winTok * 100)
          );
          store.saveProject(project);
        }
      }
      if (warnings.length > 0) {
        return {
          injectSteps: [
            {
              systemMessage: {
                systemMessage: warnings.join("\n")
              }
            }
          ]
        };
      }
    }
    return {};
  }
  if (event === "Stop") {
    if (payload.terminationReason === "MAX_TOKEN_BUDGET_EXCEEDED" || isRateLimitError(payload.error)) {
      quotaGuard.recordRateLimitSignal(payload.error || payload.terminationReason || "quota_limit");
      if (store && hasProject) {
        const cpMgr = new ContextCheckpointManager(store);
        const quota = quotaGuard.getSummary();
        const cp = cpMgr.createCheckpoint({
          reason: "quota_5h_safe_stop",
          completedSummary: `Auto-saved checkpoint on ${payload.terminationReason ?? "rate-limit"} termination.`,
          resumeInstructions: "Resume from this checkpoint once quota/token budget resets.",
          safeResumeAfterIso: quota.safeResumeAfterIso
        });
        quotaGuard.markSafeStopCompleted(cp.id);
      }
      return { decision: "allow" };
    }
    return { decision: "allow" };
  }
  return {};
}
var isDirectRun = process.argv[1] && (process.argv[1].endsWith("hook-runner.mjs") || process.argv[1].endsWith("hook-runner.ts"));
if (isDirectRun) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => {
    raw += chunk;
  });
  process.stdin.on("end", () => {
    let parsedEventName = "";
    try {
      const payload = raw.trim() ? JSON.parse(raw) : {};
      parsedEventName = typeof payload.hookEventName === "string" ? payload.hookEventName : "";
      const result = handleHookPayload(payload);
      process.stdout.write(JSON.stringify(result));
    } catch {
      if (parsedEventName === "PreToolUse") {
        process.stdout.write(
          JSON.stringify({
            decision: "force_ask",
            reason: "Helion Crew PreToolUse safety hook encountered an internal error; manual confirmation required."
          })
        );
      } else {
        process.stdout.write("{}");
      }
    }
  });
}
export {
  handleHookPayload
};
