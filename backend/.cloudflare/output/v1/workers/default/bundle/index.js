var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/hono/dist/http-exception.js
var HTTPException = class extends Error {
  static {
    __name(this, "HTTPException");
  }
  res;
  status;
  /**
  * Creates an instance of `HTTPException`.
  * @param status - HTTP status code for the exception. Defaults to 500.
  * @param options - Additional options for the exception.
  */
  constructor(status = 500, options) {
    super(options?.message, { cause: options?.cause });
    this.res = options?.res;
    this.status = status;
  }
  /**
  * Returns the response object associated with the exception.
  * If a response object is not provided, a new response is created with the error message and status code.
  * @returns The response object.
  */
  getResponse() {
    if (this.res) return new Response(this.res.body, {
      status: this.status,
      headers: this.res.headers
    });
    return new Response(this.message, { status: this.status });
  }
};

// node_modules/hono/dist/request/constants.js
var GET_MATCH_RESULT = /* @__PURE__ */ Symbol();

// node_modules/hono/dist/utils/buffer.js
var bufferToFormData = /* @__PURE__ */ __name((arrayBuffer, contentType) => {
  return new Response(arrayBuffer, { headers: { "Content-Type": contentType.replace(/^[^;]+/, (mediaType) => mediaType.toLowerCase()) } }).formData();
}, "bufferToFormData");

// node_modules/hono/dist/utils/body.js
var MAX_NESTED_OBJECTS = 1e4;
var isRawRequest = /* @__PURE__ */ __name((request) => "headers" in request, "isRawRequest");
var parseBody = /* @__PURE__ */ __name(async (request, options = /* @__PURE__ */ Object.create(null)) => {
  const { all = false, dot = false } = options;
  const mediaType = (isRawRequest(request) ? request.headers : request.raw.headers).get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (mediaType === "multipart/form-data" || mediaType === "application/x-www-form-urlencoded") return parseFormData(request, {
    all,
    dot
  });
  return {};
}, "parseBody");
async function parseFormData(request, options) {
  if (!isRawRequest(request) && request.bodyCache.formData) return convertFormDataToBodyData(await request.bodyCache.formData, options);
  const headers = isRawRequest(request) ? request.headers : request.raw.headers;
  const arrayBuffer = await request.arrayBuffer();
  const formDataPromise = bufferToFormData(arrayBuffer, headers.get("Content-Type") || "");
  if (!isRawRequest(request)) request.bodyCache.formData = formDataPromise;
  const formData = await formDataPromise;
  if (formData) return convertFormDataToBodyData(formData, options);
  return {};
}
__name(parseFormData, "parseFormData");
function convertFormDataToBodyData(formData, options) {
  const form = /* @__PURE__ */ Object.create(null);
  const nestingState = { count: 0 };
  formData.forEach((value, key) => {
    if (!(options.all || key.endsWith("[]"))) form[key] = value;
    else handleParsingAllValues(form, key, value);
  });
  if (options.dot) Object.entries(form).forEach(([key, value]) => {
    if (key.includes(".")) {
      handleParsingNestedValues(form, key, value, nestingState);
      delete form[key];
    }
  });
  return form;
}
__name(convertFormDataToBodyData, "convertFormDataToBodyData");
var handleParsingAllValues = /* @__PURE__ */ __name((form, key, value) => {
  if (form[key] !== void 0) {
    if (Array.isArray(form[key])) form[key].push(value);
    else form[key] = [form[key], value];
  } else if (!key.endsWith("[]")) form[key] = value;
  else form[key] = [value];
}, "handleParsingAllValues");
var handleParsingNestedValues = /* @__PURE__ */ __name((form, key, value, state) => {
  if (/(?:^|\.)(?:__proto__|constructor\.prototype)\./.test(key)) return;
  let nestedForm = form;
  const keys = key.split(".", 34);
  if (keys.length > 33) throwNestingLimitExceeded();
  keys.forEach((key2, index) => {
    if (index === keys.length - 1) nestedForm[key2] = value;
    else {
      if (!nestedForm[key2] || typeof nestedForm[key2] !== "object" || Array.isArray(nestedForm[key2]) || nestedForm[key2] instanceof File) {
        if (state.count++ >= MAX_NESTED_OBJECTS) throwNestingLimitExceeded();
        nestedForm[key2] = /* @__PURE__ */ Object.create(null);
      }
      nestedForm = nestedForm[key2];
    }
  });
}, "handleParsingNestedValues");
var throwNestingLimitExceeded = /* @__PURE__ */ __name(() => {
  throw new Error("Nesting limit exceeded");
}, "throwNestingLimitExceeded");

// node_modules/hono/dist/utils/url.js
var splitPath = /* @__PURE__ */ __name((path) => {
  const paths = path.split("/");
  if (paths[0] === "") paths.shift();
  return paths;
}, "splitPath");
var splitRoutingPath = /* @__PURE__ */ __name((routePath2) => {
  const { groups, path } = extractGroupsFromPath(routePath2);
  const paths = splitPath(path);
  return replaceGroupMarks(paths, groups);
}, "splitRoutingPath");
var extractGroupsFromPath = /* @__PURE__ */ __name((path) => {
  const groups = [];
  path = path.replace(/\{[^}]+\}/g, (match2, index) => {
    const mark = `@${index}`;
    groups.push([mark, match2]);
    return mark;
  });
  return {
    groups,
    path
  };
}, "extractGroupsFromPath");
var replaceGroupMarks = /* @__PURE__ */ __name((paths, groups) => {
  for (let i = groups.length - 1; i >= 0; i--) {
    const [mark] = groups[i];
    for (let j = paths.length - 1; j >= 0; j--) if (paths[j].includes(mark)) {
      paths[j] = paths[j].replace(mark, groups[i][1]);
      break;
    }
  }
  return paths;
}, "replaceGroupMarks");
var patternCache = {};
var getPattern = /* @__PURE__ */ __name((label, next) => {
  if (label === "*") return "*";
  const match2 = label.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
  if (match2) {
    const cacheKey = `${label}#${next}`;
    if (!patternCache[cacheKey]) {
      if (match2[2]) patternCache[cacheKey] = next === "" ? [
        cacheKey,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/$)`)
      ] : next && next[0] !== ":" && next[0] !== "*" ? [
        cacheKey,
        match2[1],
        new RegExp(`^(?:${match2[2]})(?=/${next})`)
      ] : [
        label,
        match2[1],
        new RegExp(`^(?:${match2[2]})$`)
      ];
      else patternCache[cacheKey] = [
        label,
        match2[1],
        true
      ];
    }
    return patternCache[cacheKey];
  }
  return null;
}, "getPattern");
var tryDecode = /* @__PURE__ */ __name((str, decoder2) => {
  try {
    return decoder2(str);
  } catch {
    return str.replace(/(?:%[0-9A-Fa-f]{2})+/g, (match2) => {
      try {
        return decoder2(match2);
      } catch {
        return match2;
      }
    });
  }
}, "tryDecode");
var decodeURIWithPreservedPercent = /* @__PURE__ */ __name((value) => decodeURI(value.includes("%25") ? value.replace(/%25/g, "%2525") : value), "decodeURIWithPreservedPercent");
var getPath = /* @__PURE__ */ __name((request) => {
  const url = request.url;
  const start = url.charCodeAt(0) === 47 ? 0 : url.indexOf("/", url.indexOf(":") + 4);
  let i = start;
  for (; i < url.length; i++) {
    const charCode = url.charCodeAt(i);
    if (charCode === 37) {
      const queryIndex = url.indexOf("?", i);
      const hashIndex = url.indexOf("#", i);
      const end = queryIndex === -1 ? hashIndex === -1 ? void 0 : hashIndex : hashIndex === -1 ? queryIndex : Math.min(queryIndex, hashIndex);
      const path = url.slice(start, end);
      const decoded = tryDecode(path, decodeURIWithPreservedPercent);
      if (/%(?![0-9A-Fa-f]{2})/.test(path)) {
        const rewritten = new URL("http://localhost");
        rewritten.pathname = decoded.replace(/[\\\t\n\r]/g, encodeURIComponent);
        if (tryDecode(rewritten.pathname, decodeURIWithPreservedPercent) !== decoded) return tryDecode(path.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"), decodeURIWithPreservedPercent);
      }
      return decoded;
    } else if (charCode === 63 || charCode === 35) break;
  }
  return url.slice(start, i);
}, "getPath");
var getPathNoStrict = /* @__PURE__ */ __name((request) => {
  const result = getPath(request);
  return result.length > 1 && result.at(-1) === "/" ? result.slice(0, -1) : result;
}, "getPathNoStrict");
var mergePath = /* @__PURE__ */ __name((base, sub, ...rest) => {
  if (rest.length) sub = mergePath(sub, ...rest);
  return `${base?.[0] === "/" ? "" : "/"}${base}${sub === "/" ? "" : `${base?.at(-1) === "/" ? "" : "/"}${sub?.[0] === "/" ? sub.slice(1) : sub}`}`;
}, "mergePath");
var checkOptionalParameter = /* @__PURE__ */ __name((path) => {
  if (path.charCodeAt(path.length - 1) !== 63 || !path.includes(":")) return null;
  const segments = path.split("/");
  const results = [];
  let basePath = "";
  segments.forEach((segment) => {
    if (segment !== "" && !/\:/.test(segment)) basePath += "/" + segment;
    else if (/\:/.test(segment)) {
      if (segment.charCodeAt(segment.length - 1) === 63) {
        if (results.length === 0 && basePath === "") results.push("/");
        else results.push(basePath);
        const optionalSegment = segment.slice(0, -1);
        basePath += "/" + optionalSegment;
        results.push(basePath);
      } else basePath += "/" + segment;
    }
  });
  return results.filter((v, i, a) => a.indexOf(v) === i);
}, "checkOptionalParameter");
var tryDecodeURIComponent = /* @__PURE__ */ __name((str) => str.indexOf("%") !== -1 ? tryDecode(str, decodeURIComponent_) : str, "tryDecodeURIComponent");
var _decodeURI = /* @__PURE__ */ __name((value) => {
  if (value.indexOf("+") !== -1) value = value.replace(/\+/g, " ");
  return tryDecodeURIComponent(value);
}, "_decodeURI");
var _getQueryParam = /* @__PURE__ */ __name((url, key, multiple) => {
  const hashIndex = url.indexOf("#", 8);
  if (hashIndex !== -1) url = url.slice(0, hashIndex);
  let encoded;
  if (!multiple && key && !/[%+&=]/.test(key)) {
    const queryIndex = url.indexOf("?", 8);
    let keyIndex2 = queryIndex;
    if (keyIndex2 === -1) return;
    if (!url.startsWith(key, keyIndex2 + 1)) keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    while (keyIndex2 !== -1) {
      const trailingKeyCode = url.charCodeAt(keyIndex2 + key.length + 1);
      if (trailingKeyCode === 61 || trailingKeyCode === 38 || isNaN(trailingKeyCode)) {
        if (keyIndex2 > queryIndex && /(?:^|&)[^=&]*[%+]/.test(url.slice(queryIndex + 1, keyIndex2))) break;
        if (trailingKeyCode === 61) {
          const valueIndex = keyIndex2 + key.length + 2;
          const endIndex = url.indexOf("&", valueIndex);
          return _decodeURI(url.slice(valueIndex, endIndex === -1 ? void 0 : endIndex));
        }
        return "";
      }
      keyIndex2 = url.indexOf(`&${key}`, keyIndex2 + 1);
    }
    encoded = /[%+]/.test(url);
    if (!encoded) return;
  }
  const results = /* @__PURE__ */ Object.create(null);
  encoded ??= /[%+]/.test(url);
  let keyIndex = url.indexOf("?", 8);
  while (keyIndex !== -1) {
    const nextKeyIndex = url.indexOf("&", keyIndex + 1);
    let valueIndex = url.indexOf("=", keyIndex);
    if (valueIndex > nextKeyIndex && nextKeyIndex !== -1) valueIndex = -1;
    let name = url.slice(keyIndex + 1, valueIndex === -1 ? nextKeyIndex === -1 ? void 0 : nextKeyIndex : valueIndex);
    if (encoded) name = _decodeURI(name);
    keyIndex = nextKeyIndex;
    if (name === "") continue;
    let value;
    if (valueIndex === -1) value = "";
    else {
      value = url.slice(valueIndex + 1, nextKeyIndex === -1 ? void 0 : nextKeyIndex);
      if (encoded) value = _decodeURI(value);
    }
    if (multiple) {
      if (!(results[name] && Array.isArray(results[name]))) results[name] = [];
      results[name].push(value);
    } else results[name] ??= value;
  }
  return key ? results[key] : results;
}, "_getQueryParam");
var getQueryParam = _getQueryParam;
var getQueryParams = /* @__PURE__ */ __name((url, key) => {
  return _getQueryParam(url, key, true);
}, "getQueryParams");
var decodeURIComponent_ = decodeURIComponent;

// node_modules/hono/dist/request.js
var HonoRequest = class {
  static {
    __name(this, "HonoRequest");
  }
  /**
  * `.raw` can get the raw Request object.
  *
  * @see {@link https://hono.dev/docs/api/request#raw}
  *
  * @example
  * ```ts
  * // For Cloudflare Workers
  * app.post('/', async (c) => {
  *   const metadata = c.req.raw.cf?.hostMetadata?
  *   ...
  * })
  * ```
  */
  raw;
  #validatedData;
  #matchResult;
  routeIndex = 0;
  /**
  * `.path` can get the pathname of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#path}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const pathname = c.req.path // `/about/me`
  * })
  * ```
  */
  path;
  bodyCache = {};
  constructor(request, path = "/", matchResult = [[]]) {
    this.raw = request;
    this.path = path;
    this.#matchResult = matchResult;
  }
  param(key) {
    return key ? this.#getDecodedParam(key) : this.#getAllDecodedParams();
  }
  #getDecodedParam(key) {
    const paramKey = this.#matchResult[0][this.routeIndex]?.[1][key];
    const param = this.#getParamValue(paramKey);
    return param && tryDecodeURIComponent(param);
  }
  #getAllDecodedParams() {
    const decoded = {};
    const keys = Object.keys(this.#matchResult[0][this.routeIndex]?.[1] ?? {});
    for (const key of keys) {
      const value = this.#getParamValue(this.#matchResult[0][this.routeIndex][1][key]);
      if (value !== void 0) decoded[key] = tryDecodeURIComponent(value);
    }
    return decoded;
  }
  #getParamValue(paramKey) {
    return this.#matchResult[1] ? this.#matchResult[1][paramKey] : paramKey;
  }
  query(key) {
    return getQueryParam(this.url, key);
  }
  queries(key) {
    return getQueryParams(this.url, key);
  }
  header(name) {
    if (name) return this.raw.headers.get(name) ?? void 0;
    const headerData = /* @__PURE__ */ Object.create(null);
    this.raw.headers.forEach((value, key) => {
      headerData[key] = value;
    });
    return headerData;
  }
  async parseBody(options) {
    return parseBody(this, options);
  }
  #cachedBody = /* @__PURE__ */ __name((key) => {
    const { bodyCache, raw: raw2 } = this;
    const cachedBody = bodyCache[key];
    if (cachedBody) return cachedBody;
    for (const anyCachedKey in bodyCache) return bodyCache[anyCachedKey].then((body) => {
      if (anyCachedKey === "json") body = JSON.stringify(body);
      const contentType = anyCachedKey === "formData" ? void 0 : raw2.headers.get("content-type");
      return new Response(body, { headers: contentType ? { "Content-Type": contentType } : void 0 })[key]();
    });
    return bodyCache[key] = raw2[key]();
  }, "#cachedBody");
  /**
  * `.json()` can parse Request body of type `application/json`
  *
  * @see {@link https://hono.dev/docs/api/request#json}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.json()
  * })
  * ```
  */
  json() {
    return this.#cachedBody("text").then((text) => JSON.parse(text));
  }
  /**
  * `.text()` can parse Request body of type `text/plain`
  *
  * @see {@link https://hono.dev/docs/api/request#text}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.text()
  * })
  * ```
  */
  text() {
    return this.#cachedBody("text");
  }
  /**
  * `.arrayBuffer()` parse Request body as an `ArrayBuffer`
  *
  * @see {@link https://hono.dev/docs/api/request#arraybuffer}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.arrayBuffer()
  * })
  * ```
  */
  arrayBuffer() {
    return this.#cachedBody("arrayBuffer");
  }
  /**
  * `.bytes()` parses the request body as a `Uint8Array`.
  *
  * @see {@link https://hono.dev/docs/api/request#bytes}
  *
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.bytes()
  * })
  * ```
  */
  bytes() {
    return this.#cachedBody("arrayBuffer").then((buffer) => new Uint8Array(buffer));
  }
  /**
  * Parses the request body as a `Blob`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.blob();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#blob
  */
  blob() {
    return this.#cachedBody("blob");
  }
  /**
  * Parses the request body as `FormData`.
  * @example
  * ```ts
  * app.post('/entry', async (c) => {
  *   const body = await c.req.formData();
  * });
  * ```
  * @see https://hono.dev/docs/api/request#formdata
  */
  formData() {
    return this.#cachedBody("formData");
  }
  /**
  * Adds validated data to the request.
  *
  * @param target - The target of the validation.
  * @param data - The validated data to add.
  */
  addValidatedData(target, data) {
    (this.#validatedData ??= {})[target] = data;
  }
  valid(target) {
    return this.#validatedData?.[target];
  }
  /**
  * `.url` can get the request url strings.
  *
  * @see {@link https://hono.dev/docs/api/request#url}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const url = c.req.url // `http://localhost:8787/about/me`
  *   ...
  * })
  * ```
  */
  get url() {
    return this.raw.url;
  }
  /**
  * `.method` can get the method name of the request.
  *
  * @see {@link https://hono.dev/docs/api/request#method}
  *
  * @example
  * ```ts
  * app.get('/about/me', (c) => {
  *   const method = c.req.method // `GET`
  * })
  * ```
  */
  get method() {
    return this.raw.method;
  }
  get [GET_MATCH_RESULT]() {
    return this.#matchResult;
  }
  /**
  * `.matchedRoutes` can return a matched route in the handler
  *
  * @deprecated
  *
  * Use matchedRoutes helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#matchedroutes}
  *
  * @example
  * ```ts
  * app.use('*', async function logger(c, next) {
  *   await next()
  *   c.req.matchedRoutes.forEach(({ handler, method, path }, i) => {
  *     const name = handler.name || (handler.length < 2 ? '[handler]' : '[middleware]')
  *     console.log(
  *       method,
  *       ' ',
  *       path,
  *       ' '.repeat(Math.max(10 - path.length, 0)),
  *       name,
  *       i === c.req.routeIndex ? '<- respond from here' : ''
  *     )
  *   })
  * })
  * ```
  */
  get matchedRoutes() {
    return this.#matchResult[0].map(([[, route]]) => route);
  }
  /**
  * `.routePath` can retrieve the path registered within the handler
  *
  * @deprecated
  *
  * Use routePath helper defined in "hono/route" instead.
  *
  * @see {@link https://hono.dev/docs/api/request#routepath}
  *
  * @example
  * ```ts
  * app.get('/posts/:id', (c) => {
  *   return c.json({ path: c.req.routePath })
  * })
  * ```
  */
  get routePath() {
    return this.#matchResult[0].map(([[, route]]) => route)[this.routeIndex].path;
  }
};

// node_modules/hono/dist/utils/html.js
var HtmlEscapedCallbackPhase = {
  Stringify: 1,
  BeforeStream: 2,
  Stream: 3
};
var raw = /* @__PURE__ */ __name((value, callbacks) => {
  const escapedString = new String(value);
  escapedString.isEscaped = true;
  escapedString.callbacks = callbacks;
  return escapedString;
}, "raw");
var resolveCallback = /* @__PURE__ */ __name(async (str, phase, preserveCallbacks, context, buffer) => {
  if (typeof str === "object" && !(str instanceof String)) {
    if (!(str instanceof Promise)) str = str.toString();
    if (str instanceof Promise) str = await str;
  }
  const callbacks = str.callbacks;
  if (!callbacks?.length) return Promise.resolve(str);
  if (buffer) buffer[0] += str;
  else buffer = [str];
  const resStr = Promise.all(callbacks.map((c) => c({
    phase,
    buffer,
    context
  }))).then((res) => Promise.all(res.filter(Boolean).map((str2) => resolveCallback(str2, phase, false, context, buffer))).then(() => buffer[0]));
  if (preserveCallbacks) return raw(await resStr, callbacks);
  else return resStr;
}, "resolveCallback");

// node_modules/hono/dist/context.js
var TEXT_PLAIN = "text/plain; charset=UTF-8";
var setDefaultContentType = /* @__PURE__ */ __name((contentType, headers) => {
  return {
    "Content-Type": contentType,
    ...headers
  };
}, "setDefaultContentType");
var createResponseInstance = /* @__PURE__ */ __name((body, init) => new Response(body, init), "createResponseInstance");
var Context = class {
  static {
    __name(this, "Context");
  }
  #rawRequest;
  #req;
  /**
  * `.env` can get bindings (environment variables, secrets, KV namespaces, D1 database, R2 bucket etc.) in Cloudflare Workers.
  *
  * @see {@link https://hono.dev/docs/api/context#env}
  *
  * @example
  * ```ts
  * // Environment object for Cloudflare Workers
  * app.get('*', async c => {
  *   const counter = c.env.COUNTER
  * })
  * ```
  */
  env = {};
  #var;
  finalized = false;
  /**
  * `.error` can get the error object from the middleware if the Handler throws an error.
  *
  * @see {@link https://hono.dev/docs/api/context#error}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   await next()
  *   if (c.error) {
  *     // do something...
  *   }
  * })
  * ```
  */
  error;
  #status;
  #executionCtx;
  #res;
  #layout;
  #renderer;
  #notFoundHandler;
  #preparedHeaders;
  #matchResult;
  #path;
  /**
  * Creates an instance of the Context class.
  *
  * @param req - The Request object.
  * @param options - Optional configuration options for the context.
  */
  constructor(req, options) {
    this.#rawRequest = req;
    if (options) {
      this.#executionCtx = options.executionCtx;
      this.env = options.env;
      this.#notFoundHandler = options.notFoundHandler;
      this.#path = options.path;
      this.#matchResult = options.matchResult;
    }
  }
  /**
  * `.req` is the instance of {@link HonoRequest}.
  */
  get req() {
    this.#req ??= new HonoRequest(this.#rawRequest, this.#path, this.#matchResult);
    return this.#req;
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#event}
  * The FetchEvent associated with the current request.
  *
  * @throws Will throw an error if the context does not have a FetchEvent.
  */
  get event() {
    if (this.#executionCtx && "respondWith" in this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no FetchEvent");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#executionctx}
  * The ExecutionContext associated with the current request.
  *
  * @throws Will throw an error if the context does not have an ExecutionContext.
  */
  get executionCtx() {
    if (this.#executionCtx) return this.#executionCtx;
    else throw Error("This context has no ExecutionContext");
  }
  /**
  * @see {@link https://hono.dev/docs/api/context#res}
  * The Response object for the current request.
  */
  get res() {
    return this.#res ||= createResponseInstance(null, { headers: this.#preparedHeaders ??= new Headers() });
  }
  /**
  * Sets the Response object for the current request.
  *
  * @param _res - The Response object to set.
  */
  set res(_res) {
    if (this.#res && _res) {
      _res = createResponseInstance(_res.body, _res);
      for (const [k, v] of this.#res.headers.entries()) {
        if (k === "content-type") continue;
        if (k === "set-cookie") {
          const cookies = this.#res.headers.getSetCookie();
          _res.headers.delete("set-cookie");
          for (const cookie of cookies) _res.headers.append("set-cookie", cookie);
        } else _res.headers.set(k, v);
      }
    }
    this.#res = _res;
    this.finalized = true;
  }
  /**
  * `.render()` can create a response within a layout.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   return c.render('Hello!')
  * })
  * ```
  */
  render = /* @__PURE__ */ __name((...args) => {
    this.#renderer ??= (content) => this.html(content);
    return this.#renderer(...args);
  }, "render");
  /**
  * Sets the layout for the response.
  *
  * @param layout - The layout to set.
  * @returns The layout function.
  */
  setLayout = /* @__PURE__ */ __name((layout) => this.#layout = layout, "setLayout");
  /**
  * Gets the current layout for the response.
  *
  * @returns The current layout function.
  */
  getLayout = /* @__PURE__ */ __name(() => this.#layout, "getLayout");
  /**
  * `.setRenderer()` can set the layout in the custom middleware.
  *
  * @see {@link https://hono.dev/docs/api/context#render-setrenderer}
  *
  * @example
  * ```tsx
  * app.use('*', async (c, next) => {
  *   c.setRenderer((content) => {
  *     return c.html(
  *       <html>
  *         <body>
  *           <p>{content}</p>
  *         </body>
  *       </html>
  *     )
  *   })
  *   await next()
  * })
  * ```
  */
  setRenderer = /* @__PURE__ */ __name((renderer) => {
    this.#renderer = renderer;
  }, "setRenderer");
  /**
  * `.header()` can set headers.
  *
  * @see {@link https://hono.dev/docs/api/context#header}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *
  *   // Append multiple headers using the append option (e.g. Vary)
  *   c.header('Vary', 'Accept-Encoding', { append: true })
  *   c.header('Vary', 'User-Agent', { append: true })
  *
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  header = /* @__PURE__ */ __name((name, value, options) => {
    if (this.finalized && !this.#res.bodyUsed) this.#res = createResponseInstance(this.#res.body, this.#res);
    const headers = this.#res ? this.#res.headers : this.#preparedHeaders ??= new Headers();
    if (value === void 0) headers.delete(name);
    else if (options?.append) headers.append(name, value);
    else headers.set(name, value);
  }, "header");
  status = /* @__PURE__ */ __name((status) => {
    this.#status = status;
  }, "status");
  /**
  * `.set()` can set the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.use('*', async (c, next) => {
  *   c.set('message', 'Hono is hot!!')
  *   await next()
  * })
  * ```
  */
  set = /* @__PURE__ */ __name((key, value) => {
    this.#var ??= /* @__PURE__ */ new Map();
    this.#var.set(key, value);
  }, "set");
  /**
  * `.get()` can use the value specified by the key.
  *
  * @see {@link https://hono.dev/docs/api/context#set-get}
  *
  * @example
  * ```ts
  * app.get('/', (c) => {
  *   const message = c.get('message')
  *   return c.text(`The message is "${message}"`)
  * })
  * ```
  */
  get = /* @__PURE__ */ __name((key) => {
    return this.#var ? this.#var.get(key) : void 0;
  }, "get");
  /**
  * `.var` can access the value of a variable.
  *
  * @see {@link https://hono.dev/docs/api/context#var}
  *
  * @example
  * ```ts
  * const result = c.var.client.oneMethod()
  * ```
  */
  get var() {
    if (!this.#var) return {};
    return Object.fromEntries(this.#var);
  }
  #newResponse(data, arg, headers) {
    let responseHeaders = this.#res ? new Headers(this.#res.headers) : this.#preparedHeaders;
    if (typeof arg === "object" && arg.headers) {
      responseHeaders ??= new Headers();
      for (const [key, value] of new Headers(arg.headers)) if (key === "set-cookie") responseHeaders.append(key, value);
      else responseHeaders.set(key, value);
    }
    if (headers) {
      if (!responseHeaders) {
        let count = 0;
        for (const k in headers) if (++count > 1 || typeof headers[k] !== "string") {
          responseHeaders = new Headers();
          break;
        }
      }
      if (responseHeaders) for (const k in headers) {
        const v = headers[k];
        if (typeof v === "string") responseHeaders.set(k, v);
        else {
          responseHeaders.delete(k);
          for (const v2 of v) responseHeaders.append(k, v2);
        }
      }
    }
    const status = typeof arg === "number" ? arg : arg?.status ?? this.#status;
    return createResponseInstance(data, {
      status,
      headers: responseHeaders ?? headers
    });
  }
  newResponse = /* @__PURE__ */ __name((...args) => this.#newResponse(...args), "newResponse");
  /**
  * `.body()` can return the HTTP response.
  * You can set headers with `.header()` and set HTTP status code with `.status`.
  * This can also be set in `.text()`, `.json()` and so on.
  *
  * @see {@link https://hono.dev/docs/api/context#body}
  *
  * @example
  * ```ts
  * app.get('/welcome', (c) => {
  *   // Set headers
  *   c.header('X-Message', 'Hello!')
  *   c.header('Content-Type', 'text/plain')
  *   // Set HTTP status code
  *   c.status(201)
  *
  *   // Return the response body
  *   return c.body('Thank you for coming')
  * })
  * ```
  */
  body = /* @__PURE__ */ __name((data, arg, headers) => this.#newResponse(data, arg, headers), "body");
  /**
  * `.text()` can render text as `Content-Type:text/plain`.
  *
  * @see {@link https://hono.dev/docs/api/context#text}
  *
  * @example
  * ```ts
  * app.get('/say', (c) => {
  *   return c.text('Hello!')
  * })
  * ```
  */
  text = /* @__PURE__ */ __name((text, arg, headers) => {
    return !this.#preparedHeaders && !this.#status && !arg && !headers && !this.finalized ? new Response(text) : this.#newResponse(text, arg, setDefaultContentType(TEXT_PLAIN, headers));
  }, "text");
  /**
  * `.json()` can render JSON as `Content-Type:application/json`.
  *
  * @see {@link https://hono.dev/docs/api/context#json}
  *
  * @example
  * ```ts
  * app.get('/api', (c) => {
  *   return c.json({ message: 'Hello!' })
  * })
  * ```
  */
  json = /* @__PURE__ */ __name((object, arg, headers) => {
    return this.#newResponse(JSON.stringify(object), arg, setDefaultContentType("application/json", headers));
  }, "json");
  html = /* @__PURE__ */ __name((html, arg, headers) => {
    const res = /* @__PURE__ */ __name((html2) => this.#newResponse(html2, arg, setDefaultContentType("text/html; charset=UTF-8", headers)), "res");
    return typeof html === "object" ? resolveCallback(html, HtmlEscapedCallbackPhase.Stringify, false, {}).then(res) : res(html);
  }, "html");
  /**
  * `.redirect()` can Redirect, default status code is 302.
  *
  * @see {@link https://hono.dev/docs/api/context#redirect}
  *
  * @example
  * ```ts
  * app.get('/redirect', (c) => {
  *   return c.redirect('/')
  * })
  * app.get('/redirect-permanently', (c) => {
  *   return c.redirect('/', 301)
  * })
  * ```
  */
  redirect = /* @__PURE__ */ __name((location, status) => {
    const locationString = String(location);
    this.header("Location", !/[^\x00-\xFF]/.test(locationString) ? locationString : encodeURI(locationString));
    return this.newResponse(null, status ?? 302);
  }, "redirect");
  /**
  * `.notFound()` can return the Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/context#notfound}
  *
  * @example
  * ```ts
  * app.get('/notfound', (c) => {
  *   return c.notFound()
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name(() => {
    this.#notFoundHandler ??= () => createResponseInstance();
    return this.#notFoundHandler(this);
  }, "notFound");
};

// node_modules/hono/dist/compose.js
var compose = /* @__PURE__ */ __name((middleware, onError, onNotFound) => {
  return (context, next) => {
    let index = -1;
    return dispatch(0);
    async function dispatch(i) {
      if (i <= index) throw new Error("next() called multiple times");
      index = i;
      let res;
      let isError = false;
      let handler;
      if (middleware[i]) {
        handler = middleware[i][0][0];
        context.req.routeIndex = i;
      } else handler = i === middleware.length && next || void 0;
      if (handler) try {
        res = await handler(context, () => dispatch(i + 1));
      } catch (err) {
        if (err instanceof Error && onError) {
          context.error = err;
          res = await onError(err, context);
          isError = true;
        } else throw err;
      }
      else if (context.finalized === false && onNotFound) res = await onNotFound(context);
      if (res && (context.finalized === false || isError)) context.res = res;
      return context;
    }
    __name(dispatch, "dispatch");
  };
}, "compose");

// node_modules/hono/dist/helper/route/index.js
var matchedRoutes = /* @__PURE__ */ __name((c) => c.req[GET_MATCH_RESULT][0].map(([[, route]]) => route), "matchedRoutes");
var routePath = /* @__PURE__ */ __name((c, index) => matchedRoutes(c).at(index ?? c.req.routeIndex)?.path ?? "", "routePath");

// node_modules/hono/dist/router.js
var METHODS = [
  "get",
  "post",
  "put",
  "delete",
  "options",
  "patch",
  "query"
];
var MESSAGE_MATCHER_IS_ALREADY_BUILT = "Can not add a route since the matcher is already built.";
var UnsupportedPathError = class extends Error {
  static {
    __name(this, "UnsupportedPathError");
  }
};

// node_modules/hono/dist/utils/constants.js
var COMPOSED_HANDLER = "__COMPOSED_HANDLER";

// node_modules/hono/dist/utils/mount.js
var countTrailingSlashes = /* @__PURE__ */ __name((path) => {
  let index = path.length;
  while (index > 0 && path.charCodeAt(index - 1) === 47) index--;
  return path.length - index;
}, "countTrailingSlashes");
var getPathPrefixLength = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (!/[:*]/.test(pathPrefix)) return pathPrefix.length;
  const path = c.req.path;
  const matchResult = c.req[GET_MATCH_RESULT];
  const paramNames = /* @__PURE__ */ new Set();
  let length = 0;
  for (const part of splitRoutingPath(pathPrefix)) {
    if (part[0] === ":" && part.endsWith("}?")) throw new Error(`mount(): Optional regular expression parameters are not supported in "${routePath2}".`);
    const pattern = getPattern(part);
    if (pattern && pattern !== "*") {
      const name = pattern[1];
      if (paramNames.has(name)) throw new Error(`mount(): Duplicate path parameter "${name}" in "${routePath2}".`);
      paramNames.add(name);
    }
    if (pattern && pattern !== "*" && pattern[2] !== true) {
      const value = matchResult.length === 2 ? matchResult[1][matchResult[0][c.req.routeIndex][1][pattern[1]]] : matchResult[0][c.req.routeIndex][1][pattern[1]];
      length += value.length + 1;
    } else if (pattern || part.endsWith("*")) {
      const end = path.indexOf("/", length + 1);
      length = end === -1 ? path.length : end;
    } else length += part.length + 1;
  }
  return length;
}, "getPathPrefixLength");
var createMountedRequest = /* @__PURE__ */ __name((c, pathPrefix, routePath2) => {
  if (/[^/]\*$/.test(routePath2)) throw new Error(`mount(): Wildcard must follow "/" in "${routePath2}".`);
  const prefixLength = getPathPrefixLength(c, pathPrefix, routePath2);
  const path = c.req.path.slice(prefixLength) || "/";
  if (prefixLength > c.req.path.length || path[0] !== "/" || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawUrl = c.req.raw.url;
  if (/^[^/?#]*\/\/[^/?#\\]*[?#\\]/.test(rawUrl)) throw new HTTPException(400, { message: "Invalid mounted path" });
  const rawPathEnd = rawUrl.search(/[?#]/);
  const rawTrailingSlashes = countTrailingSlashes(rawPathEnd === -1 ? rawUrl : rawUrl.slice(0, rawPathEnd));
  if (rawTrailingSlashes > 1 && countTrailingSlashes(c.req.path) === rawTrailingSlashes - 1) throw new HTTPException(400, { message: "Invalid mounted path" });
  const url = new URL(rawUrl);
  url.pathname = path.replace(/[\\\t\n\r]/g, encodeURIComponent);
  if (path.includes("%")) {
    let decoded;
    try {
      decoded = decodeURI(path);
    } catch {
    }
    if (decoded === void 0) {
      if (tryDecode(url.pathname, (value) => decodeURI(value.replace(/%25/g, "%2525"))) !== path) throw new HTTPException(400, { message: "Invalid mounted path" });
    }
  }
  return new Request(url, c.req.raw);
}, "createMountedRequest");

// node_modules/hono/dist/hono-base.js
var notFoundHandler = /* @__PURE__ */ __name((c) => {
  return c.text("404 Not Found", 404);
}, "notFoundHandler");
var errorHandler = /* @__PURE__ */ __name((err, c) => {
  if ("getResponse" in err) {
    const res = err.getResponse();
    return c.newResponse(res.body, res);
  }
  console.error(err);
  return c.text("Internal Server Error", 500);
}, "errorHandler");
var Hono = class Hono2 {
  static {
    __name(this, "Hono");
  }
  get;
  post;
  put;
  delete;
  options;
  patch;
  query;
  all;
  on;
  use;
  router;
  getPath;
  _basePath = "/";
  #path = "/";
  routes = [];
  constructor(options = {}) {
    [...METHODS, "all"].forEach((method) => {
      this[method] = (args1, ...args) => {
        const methodName = method.toUpperCase();
        if (typeof args1 === "string") this.#path = args1;
        else this.#addRoute(methodName, this.#path, args1);
        args.forEach((handler) => {
          this.#addRoute(methodName, this.#path, handler);
        });
        return this;
      };
    });
    this.on = (method, path, ...handlers) => {
      for (const p of [path].flat()) {
        this.#path = p;
        for (const m of [method].flat()) {
          const methodName = m.toUpperCase();
          for (const handler of handlers) this.#addRoute(methodName, this.#path, handler);
        }
      }
      return this;
    };
    this.use = (arg1, ...handlers) => {
      if (typeof arg1 === "string") this.#path = arg1;
      else {
        this.#path = "*";
        handlers.unshift(arg1);
      }
      handlers.forEach((handler) => {
        this.#addRoute("ALL", this.#path, handler);
      });
      return this;
    };
    const { strict, ...optionsWithoutStrict } = options;
    Object.assign(this, optionsWithoutStrict);
    this.getPath = strict ?? true ? options.getPath ?? getPath : getPathNoStrict;
  }
  #clone() {
    const clone = new Hono2({
      router: this.router,
      getPath: this.getPath
    });
    clone.errorHandler = this.errorHandler;
    clone.#notFoundHandler = this.#notFoundHandler;
    clone.routes = this.routes;
    return clone;
  }
  #notFoundHandler = notFoundHandler;
  errorHandler = errorHandler;
  /**
  * `.route()` allows grouping other Hono instance in routes.
  *
  * @see {@link https://hono.dev/docs/api/routing#grouping}
  *
  * @param {string} path - base Path
  * @param {Hono} app - other Hono instance
  * @returns {Hono} routed Hono instance
  *
  * @example
  * ```ts
  * const app = new Hono()
  * const app2 = new Hono()
  *
  * app2.get("/user", (c) => c.text("user"))
  * app.route("/api", app2) // GET /api/user
  * ```
  */
  route(path, app2) {
    const subApp = this.basePath(path);
    app2.routes.map((r) => {
      let handler;
      if (app2.errorHandler === errorHandler) handler = r.handler;
      else {
        handler = /* @__PURE__ */ __name(async (c, next) => (await compose([], app2.errorHandler)(c, () => r.handler(c, next))).res, "handler");
        handler[COMPOSED_HANDLER] = r.handler;
      }
      subApp.#addRoute(r.method, r.path, handler, r.basePath);
    });
    return this;
  }
  /**
  * `.basePath()` allows base paths to be specified.
  *
  * @see {@link https://hono.dev/docs/api/routing#base-path}
  *
  * @param {string} path - base Path
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * const api = new Hono().basePath('/api')
  * ```
  */
  basePath(path) {
    const subApp = this.#clone();
    subApp._basePath = mergePath(this._basePath, path);
    return subApp;
  }
  /**
  * `.onError()` handles an error and returns a customized Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#error-handling}
  *
  * @param {ErrorHandler} handler - request Handler for error
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.onError((err, c) => {
  *   console.error(`${err}`)
  *   return c.text('Custom Error Message', 500)
  * })
  * ```
  */
  onError = /* @__PURE__ */ __name((handler) => {
    this.errorHandler = handler;
    return this;
  }, "onError");
  /**
  * `.notFound()` allows you to customize a Not Found Response.
  *
  * @see {@link https://hono.dev/docs/api/hono#not-found}
  *
  * @param {NotFoundHandler} handler - request handler for not-found
  * @returns {Hono} changed Hono instance
  *
  * @example
  * ```ts
  * app.notFound((c) => {
  *   return c.text('Custom 404 Message', 404)
  * })
  * ```
  */
  notFound = /* @__PURE__ */ __name((handler) => {
    this.#notFoundHandler = handler;
    return this;
  }, "notFound");
  /**
  * `.mount()` allows you to mount applications built with other frameworks into your Hono application.
  *
  * @deprecated Use `mount()` from `hono/mount` instead. `.mount()` will be removed in v5.
  *
  * @see {@link https://hono.dev/docs/api/hono#mount}
  *
  * @param {string} path - base Path
  * @param {Function} applicationHandler - other Request Handler
  * @param {MountOptions} [options] - options of `.mount()`
  * @returns {Hono} mounted Hono instance
  * @throws {Error} If automatic request rewriting encounters duplicate path parameter names or an optional regular expression parameter.
  * @throws {HTTPException} With status 400 if automatic request rewriting cannot safely preserve the routed path.
  *
  * @example
  * ```ts
  * import { Router as IttyRouter } from 'itty-router'
  * import { Hono } from 'hono'
  * // Create itty-router application
  * const ittyRouter = IttyRouter()
  * // GET /itty-router/hello
  * ittyRouter.get('/hello', () => new Response('Hello from itty-router'))
  *
  * const app = new Hono()
  * app.mount('/itty-router', ittyRouter.handle)
  * ```
  *
  * @example
  * ```ts
  * const app = new Hono()
  * // Send the request to another application without modification.
  * app.mount('/app', anotherApp, {
  *   replaceRequest: (req) => req,
  * })
  * ```
  */
  mount(path, applicationHandler, options) {
    let replaceRequest;
    let optionHandler;
    if (options) {
      if (typeof options === "function") optionHandler = options;
      else {
        optionHandler = options.optionHandler;
        if (options.replaceRequest === false) replaceRequest = /* @__PURE__ */ __name((request) => request, "replaceRequest");
        else replaceRequest = options.replaceRequest;
      }
    }
    const getOptions = optionHandler ? (c) => {
      const options2 = optionHandler(c);
      return Array.isArray(options2) ? options2 : [options2];
    } : (c) => {
      let executionContext = void 0;
      try {
        executionContext = c.executionCtx;
      } catch {
      }
      return [c.env, executionContext];
    };
    const defaultReplaceRequest = /* @__PURE__ */ __name((c) => {
      const mountedRoutePath = routePath(c);
      return createMountedRequest(c, mountedRoutePath.replace(/\/?\*$/, ""), mountedRoutePath);
    }, "defaultReplaceRequest");
    const handler = /* @__PURE__ */ __name(async (c, next) => {
      const res = await applicationHandler(replaceRequest ? replaceRequest(c.req.raw) : defaultReplaceRequest(c), ...getOptions(c));
      if (res) return res;
      await next();
    }, "handler");
    this.#addRoute("ALL", /(?:^|\/)\*$/.test(path) ? path : mergePath(path, "*"), handler);
    return this;
  }
  #addRoute(method, path, handler, baseRoutePath) {
    path = mergePath(this._basePath, path);
    const r = {
      basePath: baseRoutePath !== void 0 ? mergePath(this._basePath, baseRoutePath) : this._basePath,
      path,
      method,
      handler
    };
    this.router.add(method, path, [handler, r]);
    this.routes.push(r);
  }
  #handleError(err, c) {
    if (err instanceof Error) return this.errorHandler(err, c);
    throw err;
  }
  #dispatch(request, executionCtx, env, method) {
    if (method === "HEAD") return (async () => {
      const res = await this.#dispatch(request, executionCtx, env, "GET");
      const headRes = new Response(null, res);
      res.body?.cancel().catch(() => {
      });
      return headRes;
    })();
    const path = this.getPath(request, { env });
    const matchResult = this.router.match(method, path);
    const c = new Context(request, {
      path,
      matchResult,
      env,
      executionCtx,
      notFoundHandler: this.#notFoundHandler
    });
    if (matchResult[0].length === 1) {
      let res;
      try {
        res = matchResult[0][0][0][0](c, async () => {
          c.res = await this.#notFoundHandler(c);
        });
      } catch (err) {
        return this.#handleError(err, c);
      }
      return res instanceof Promise ? res.then((resolved) => resolved || (c.finalized ? c.res : this.#notFoundHandler(c))).catch((err) => this.#handleError(err, c)) : res ?? this.#notFoundHandler(c);
    }
    const composed = compose(matchResult[0], this.errorHandler, this.#notFoundHandler);
    return (async () => {
      try {
        const context = await composed(c);
        if (!context.finalized) throw new Error("Context is not finalized. Did you forget to return a Response object or `await next()`?");
        return context.res;
      } catch (err) {
        return this.#handleError(err, c);
      }
    })();
  }
  /**
  * `.fetch()` will be entry point of your app.
  *
  * @see {@link https://hono.dev/docs/api/hono#fetch}
  *
  * @param {Request} request - request Object of request
  * @param {Env} env - env Object
  * @param {ExecutionContext} executionCtx - context of execution
  * @returns {Response | Promise<Response>} response of request
  *
  */
  fetch = /* @__PURE__ */ __name((request, ...rest) => {
    return this.#dispatch(request, rest[1], rest[0], request.method);
  }, "fetch");
  /**
  * `.request()` is a useful method for testing.
  * You can pass a URL or pathname to send a GET request.
  * app will return a Response object.
  * ```ts
  * test('GET /hello is ok', async () => {
  *   const res = await app.request('/hello')
  *   expect(res.status).toBe(200)
  * })
  * ```
  * @see https://hono.dev/docs/api/hono#request
  */
  request = /* @__PURE__ */ __name((input, requestInit, Env, executionCtx) => {
    if (input instanceof Request) return this.fetch(requestInit ? new Request(input, requestInit) : input, Env, executionCtx);
    input = input.toString();
    return this.fetch(new Request(/^https?:\/\//.test(input) ? input : `http://localhost${mergePath("/", input)}`, requestInit), Env, executionCtx);
  }, "request");
  /**
  * `.fire()` automatically adds a global fetch event listener.
  * This can be useful for environments that adhere to the Service Worker API, such as non-ES module Cloudflare Workers.
  * @deprecated
  * Use `fire` from `hono/service-worker` instead.
  * ```ts
  * import { Hono } from 'hono'
  * import { fire } from 'hono/service-worker'
  *
  * const app = new Hono()
  * // ...
  * fire(app)
  * ```
  * @see https://hono.dev/docs/api/hono#fire
  * @see https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
  * @see https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/
  */
  fire = /* @__PURE__ */ __name(() => {
    addEventListener("fetch", (event) => {
      event.respondWith(this.#dispatch(event.request, event, void 0, event.request.method));
    });
  }, "fire");
};

// node_modules/hono/dist/router/utils.js
var createNullObject = /* @__PURE__ */ __name(() => /* @__PURE__ */ Object.create(null), "createNullObject");

// node_modules/hono/dist/router/reg-exp-router/matcher.js
var emptyParam = [];
function match(method, path) {
  const matchers = this.buildAllMatchers();
  const match2 = /* @__PURE__ */ __name(((method2, path2) => {
    const matcher = matchers[method2] || matchers["ALL"];
    const staticMatch = matcher[2][path2];
    if (staticMatch) return staticMatch;
    const match3 = path2.match(matcher[0]);
    if (!match3) return [[], emptyParam];
    const index = match3.indexOf("", 1);
    return [matcher[1][index], match3];
  }), "match");
  this.match = match2;
  return match2(method, path);
}
__name(match, "match");

// node_modules/hono/dist/router/reg-exp-router/node.js
var LABEL_REG_EXP_STR = "[^/]+";
var ONLY_WILDCARD_REG_EXP_STR = "[^]*";
var TAIL_WILDCARD_REG_EXP_STR = "(?:|/[^]*)";
var PATH_ERROR = /* @__PURE__ */ Symbol();
var regExpMetaChars = /* @__PURE__ */ new Set(".\\+*[^]$()");
function compareKey(a, b) {
  if (a.length === 1) return b.length === 1 ? a < b ? -1 : 1 : -1;
  if (b.length === 1) return 1;
  if (a === "[^]*" || a === "(?:|/[^]*)") return b === "[^]*" ? -1 : 1;
  else if (b === "[^]*" || b === "(?:|/[^]*)") return -1;
  if (a === "[^/]+") return 1;
  else if (b === "[^/]+") return -1;
  return a.length === b.length ? a < b ? -1 : 1 : b.length - a.length;
}
__name(compareKey, "compareKey");
var Node = class Node2 {
  static {
    __name(this, "Node");
  }
  #index;
  #varIndex;
  #children = createNullObject();
  insert(tokens, index, paramMap, context, keys) {
    let node = this;
    for (let i = 0, len = tokens.length; i < len; i++) {
      const token = tokens[i];
      const pattern = token.length === 1 ? token === "*" ? i === len - 1 ? [
        "",
        "",
        ONLY_WILDCARD_REG_EXP_STR
      ] : [
        "",
        "",
        LABEL_REG_EXP_STR
      ] : null : token === "/*" ? [
        "",
        "",
        TAIL_WILDCARD_REG_EXP_STR
      ] : token.match(/^\:([^\{\}]+)(?:\{(.+)\})?$/);
      let nextNode;
      if (pattern) {
        const name = pattern[1];
        let regexpStr = pattern[2] || "[^/]+";
        if (name && pattern[2]) {
          if (new RegExp(regexpStr).test("")) throw PATH_ERROR;
          regexpStr = regexpStr.replace(/^\((?!\?:)(?=[^)]+\)$)/, "(?:");
          if (/\((?!\?:)/.test(regexpStr)) throw PATH_ERROR;
          if (regexpStr.length === 1 && regExpMetaChars.has(regexpStr)) throw PATH_ERROR;
        }
        keys.push(regexpStr);
        nextNode = node.#children[regexpStr];
        if (!nextNode) {
          if (regexpStr !== "[^]*" && regexpStr !== "(?:|/[^]*)") {
            for (const k in node.#children) if ((regexpStr.length > 1 || k.length > 1) && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          }
          nextNode = node.#children[regexpStr] = new Node2();
        }
        if (name !== "") {
          nextNode.#varIndex ??= context.varIndex++;
          paramMap.push([name, nextNode.#varIndex]);
        }
      } else {
        keys.push(token);
        nextNode = node.#children[token];
        if (!nextNode) {
          for (const k in node.#children) if (k.length > 1 && k !== "[^]*" && k !== "(?:|/[^]*)") throw PATH_ERROR;
          nextNode = node.#children[token] = new Node2();
        }
      }
      node = nextNode;
    }
    if (node.#index !== void 0) throw PATH_ERROR;
    node.#index = index;
  }
  buildRegExpStr() {
    const strList = Object.keys(this.#children).sort(compareKey).map((k) => {
      const c = this.#children[k];
      const childStr = c.buildRegExpStr();
      return childStr === "" ? "" : (typeof c.#varIndex === "number" ? `(${k})@${c.#varIndex}` : regExpMetaChars.has(k) ? `\\${k}` : k) + childStr;
    }).filter(Boolean);
    if (typeof this.#index === "number" && this.#index !== -1) strList.unshift(`#${this.#index}`);
    if (strList.length === 0) return "";
    if (strList.length === 1) return strList[0];
    return "(?:" + strList.join("|") + ")";
  }
};

// node_modules/hono/dist/router/reg-exp-router/trie.js
var Trie = class {
  static {
    __name(this, "Trie");
  }
  #context = { varIndex: 0 };
  #root = new Node();
  #index = 0;
  paths = createNullObject();
  insert(path, isStatic) {
    const keys = [];
    if (isStatic) {
      this.#root.insert(path.split(""), -1, [], this.#context, keys);
      this.paths[path] = [
        -1,
        [],
        keys
      ];
      return;
    }
    const paramAssoc = [];
    const groups = [];
    let markedPath = path;
    for (let i = 0; ; ) {
      let replaced = false;
      markedPath = markedPath.replace(/\{(?:\{[\d,]+\}|[^}])+\}/g, (m) => {
        const mark = `@\\${i}`;
        groups[i] = [mark, m];
        i++;
        replaced = true;
        return mark;
      });
      if (!replaced) break;
    }
    const tokens = markedPath.match(/(?::[^\/]+)|(?:\/\*$)|./gs) || [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const [mark] = groups[i];
      for (let j = tokens.length - 1; j >= 0; j--) if (tokens[j].indexOf(mark) !== -1) {
        tokens[j] = tokens[j].replace(mark, groups[i][1]);
        break;
      }
    }
    this.#root.insert(tokens, this.#index, paramAssoc, this.#context, keys);
    this.paths[path] = [
      this.#index++,
      paramAssoc,
      keys
    ];
  }
  buildRegExp() {
    let regexp = this.#root.buildRegExpStr();
    if (regexp === "") return [
      /^$/,
      [],
      []
    ];
    let captureIndex = 0;
    const indexReplacementMap = [];
    const paramReplacementMap = [];
    regexp = regexp.replace(/#(\d+)|@(\d+)|\.\*\$/g, (_, handlerIndex, paramIndex) => {
      if (handlerIndex !== void 0) {
        indexReplacementMap[++captureIndex] = Number(handlerIndex);
        return "$()";
      }
      if (paramIndex !== void 0) {
        paramReplacementMap[Number(paramIndex)] = ++captureIndex;
        return "";
      }
      return "";
    });
    return [
      new RegExp(`^${regexp}`),
      indexReplacementMap,
      paramReplacementMap
    ];
  }
};

// node_modules/hono/dist/router/reg-exp-router/router.js
function endsWithWildcard(keys) {
  const tail = keys[keys.length - 1];
  return tail === "[^]*" || tail === "(?:|/[^]*)";
}
__name(endsWithWildcard, "endsWithWildcard");
function covers(wildcard, target) {
  const last = wildcard.length - 1;
  for (let i = 0; i < last; i++) if (wildcard[i] !== target[i]) return false;
  return wildcard[last] === "[^]*" || target.length === last || target[last] === "/";
}
__name(covers, "covers");
var RegExpRouter = class {
  static {
    __name(this, "RegExpRouter");
  }
  name = "RegExpRouter";
  #handlers;
  #tries;
  constructor() {
    this.#handlers = { ["ALL"]: [] };
    this.#tries = { ["ALL"]: new Trie() };
  }
  #insertPath(method, path) {
    try {
      this.#tries[method].insert(path, !/\*|\/:/.test(path));
    } catch (e) {
      throw e === PATH_ERROR ? new UnsupportedPathError(path) : e;
    }
  }
  add(method, path, handler) {
    const handlers = this.#handlers;
    if (!handlers) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    const tries = this.#tries;
    if (!handlers[method]) {
      tries[method] = new Trie();
      handlers[method] = [...handlers["ALL"]];
      for (const p in tries["ALL"].paths) this.#insertPath(method, p);
    }
    if (path === "/*") path = "*";
    const methods = method === "ALL" ? Object.keys(handlers) : [method];
    const paths = checkOptionalParameter(path) || [path];
    for (const path2 of paths) for (const m of methods) {
      if (!tries[m].paths[path2]) this.#insertPath(m, path2);
      handlers[m].push([handler, path2]);
    }
  }
  match = match;
  buildAllMatchers() {
    const matchers = createNullObject();
    for (const method of Object.keys(this.#handlers)) matchers[method] = this.#buildMatcher(method);
    this.#handlers = this.#tries = void 0;
    return matchers;
  }
  #buildMatcher(method) {
    const handlers = this.#handlers[method];
    const trie = this.#tries[method];
    const staticMap = createNullObject();
    const handlerData = [];
    const [regexp, indexReplacementMap, paramReplacementMap] = trie.buildRegExp();
    const own = createNullObject();
    const entries = handlers.map(([h, p], i) => {
      (own[p] ??= []).push(i);
      return [h, trie.paths[p][1].reduceRight((map, [key, varIndex]) => {
        map[key] = paramReplacementMap[varIndex];
        return map;
      }, createNullObject())];
    });
    const wildcards = Object.keys(own).filter((p) => endsWithWildcard(trie.paths[p][2]));
    for (const path in trie.paths) {
      const [index, , keys] = trie.paths[path];
      const indexes = [...own[path]];
      for (const p of wildcards) if (p !== path && covers(trie.paths[p][2], keys)) indexes.push(...own[p]);
      const data = indexes.sort((a, b) => a - b).map((i) => entries[i]);
      if (index === -1) {
        const last = Math.max(-1, ...data.flatMap(([, map]) => Object.values(map)));
        staticMap[path] = [data, last === -1 ? emptyParam : path.match(regexp).slice(0, last + 1)];
      } else handlerData[index] = data;
    }
    return [
      regexp,
      indexReplacementMap.map((i) => handlerData[i]),
      staticMap
    ];
  }
};

// node_modules/hono/dist/router/smart-router/router.js
var SmartRouter = class {
  static {
    __name(this, "SmartRouter");
  }
  name = "SmartRouter";
  #routers = [];
  #routes = [];
  constructor(init) {
    this.#routers = init.routers;
  }
  add(method, path, handler) {
    if (!this.#routes) throw new Error(MESSAGE_MATCHER_IS_ALREADY_BUILT);
    this.#routes.push([
      method,
      path,
      handler
    ]);
  }
  match(method, path) {
    if (!this.#routes) throw new Error("Fatal error");
    const routers = this.#routers;
    const routes = this.#routes;
    const len = routers.length;
    let i = 0;
    let res;
    for (; i < len; i++) {
      const router = routers[i];
      try {
        for (let i2 = 0, len2 = routes.length; i2 < len2; i2++) router.add(...routes[i2]);
        res = router.match(method, path);
      } catch (e) {
        if (e instanceof UnsupportedPathError) continue;
        throw e;
      }
      this.match = router.match.bind(router);
      this.#routers = [router];
      this.#routes = void 0;
      break;
    }
    if (i === len) throw new Error("Fatal error");
    this.name = `SmartRouter + ${this.activeRouter.name}`;
    return res;
  }
  get activeRouter() {
    if (this.#routes || this.#routers.length !== 1) throw new Error("No active router has been determined yet.");
    return this.#routers[0];
  }
};

// node_modules/hono/dist/router/trie-router/node.js
var emptyParams = createNullObject();
var order = 0;
var Node3 = class Node4 {
  static {
    __name(this, "Node");
  }
  #methods = [];
  #children = createNullObject();
  #patterns = [];
  #pattern;
  #params = emptyParams;
  insert(method, path, handler) {
    let curNode = this;
    const parts = splitRoutingPath(path);
    const possibleKeys = /* @__PURE__ */ new Set();
    let i = 0;
    for (const p of parts) {
      const nextP = parts[++i];
      const pattern = getPattern(p, nextP) || (nextP === void 0 && p && p.indexOf("*") === p.length - 1 ? p : null);
      const isParam = Array.isArray(pattern);
      const key = isParam ? pattern[0] : pattern || p;
      const child = curNode.#children[key] ||= new Node4();
      if (pattern && !child.#pattern) {
        child.#pattern = pattern;
        curNode.#patterns.push(child);
      }
      curNode = child;
      if (isParam) possibleKeys.add(pattern[1]);
    }
    const methodMap = createNullObject();
    methodMap[method] = {
      handler,
      possibleKeys: [...possibleKeys],
      score: ++order
    };
    curNode.#methods.push(methodMap);
  }
  #pushHandlerSets(handlerSets, node, method, nodeParams, params) {
    for (let i = 0, len = node.#methods.length; i < len; i++) {
      const m = node.#methods[i];
      const handlerSet = m[method] || m["ALL"];
      if (handlerSet) {
        handlerSet.params = createNullObject();
        handlerSets.push(handlerSet);
        for (let i2 = 0, len2 = handlerSet.possibleKeys.length; i2 < len2; i2++) {
          const key = handlerSet.possibleKeys[i2];
          handlerSet.params[key] = params?.[key] && !i2 ? params[key] : nodeParams[key] ?? params?.[key];
        }
      }
    }
  }
  search(method, path) {
    const handlerSets = [];
    this.#params = emptyParams;
    let curNodes = [this];
    const parts = splitPath(path);
    const curNodesQueue = [];
    const len = parts.length;
    let partOffsets = null;
    for (let i = 0; i < len; i++) {
      const part = parts[i];
      const isLast = i === len - 1;
      const tempNodes = [];
      for (let j = 0, len2 = curNodes.length; j < len2; j++) {
        const node = curNodes[j];
        const nextNode = node.#children[part];
        if (nextNode) {
          nextNode.#params = node.#params;
          if (isLast) {
            if (nextNode.#children["*"]) this.#pushHandlerSets(handlerSets, nextNode.#children["*"], method, node.#params);
            this.#pushHandlerSets(handlerSets, nextNode, method, node.#params);
          } else tempNodes.push(nextNode);
        }
        for (const child of node.#patterns) {
          const pattern = child.#pattern;
          const params = node.#params === emptyParams ? {} : { ...node.#params };
          if (typeof pattern === "string") {
            if (pattern === "*" || part.startsWith(pattern.slice(0, -1))) {
              this.#pushHandlerSets(handlerSets, child, method, node.#params);
              if (pattern === "*" && part !== "") {
                child.#params = params;
                tempNodes.push(child);
              }
            }
            continue;
          }
          const [, name, matcher] = pattern;
          if (!part && matcher === true) continue;
          if (matcher !== true) {
            if (!partOffsets) {
              partOffsets = [];
              let offset = path[0] === "/" ? 1 : 0;
              for (let p = 0; p < len; p++) {
                partOffsets[p] = offset;
                offset += parts[p].length + 1;
              }
            }
            const restPathString = path.slice(partOffsets[i]);
            const m = matcher.exec(restPathString);
            if (m) {
              if (!Object.hasOwn(params, name)) params[name] = m[0];
              this.#pushHandlerSets(handlerSets, child, method, node.#params, params);
              if (m[0].length === restPathString.length && child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, node.#params, params);
              for (const _ in child.#children) {
                child.#params = params;
                const componentCount = m[0].match(/\//g)?.length ?? 0;
                (curNodesQueue[componentCount] ||= []).push(child);
                break;
              }
              continue;
            }
          }
          if (matcher === true || matcher.test(part)) {
            if (!Object.hasOwn(params, name)) params[name] = part;
            if (isLast) {
              this.#pushHandlerSets(handlerSets, child, method, params, node.#params);
              if (child.#children["*"]) this.#pushHandlerSets(handlerSets, child.#children["*"], method, params, node.#params);
            } else {
              child.#params = params;
              tempNodes.push(child);
            }
          }
        }
      }
      const shifted = curNodesQueue.shift();
      curNodes = shifted ? tempNodes.concat(shifted) : tempNodes;
    }
    if (handlerSets[1]) handlerSets.sort((a, b) => {
      return a.score - b.score;
    });
    return [handlerSets.map(({ handler, params }) => [handler, params])];
  }
};

// node_modules/hono/dist/router/trie-router/router.js
var TrieRouter = class {
  static {
    __name(this, "TrieRouter");
  }
  name = "TrieRouter";
  #node = new Node3();
  add(method, path, handler) {
    for (const result of checkOptionalParameter(path) || [path]) this.#node.insert(method, result, handler);
  }
  match(method, path) {
    return this.#node.search(method, path);
  }
};

// node_modules/hono/dist/hono.js
var Hono3 = class extends Hono {
  static {
    __name(this, "Hono");
  }
  /**
  * Creates an instance of the Hono class.
  *
  * @param options - Optional configuration options for the Hono instance.
  */
  constructor(options = {}) {
    super(options);
    this.router = options.router ?? new SmartRouter({ routers: [new RegExpRouter(), new TrieRouter()] });
  }
};

// node_modules/hono/dist/middleware/cors/index.js
var cors = /* @__PURE__ */ __name((options) => {
  const opts = {
    origin: "*",
    allowMethods: [
      "GET",
      "HEAD",
      "PUT",
      "POST",
      "DELETE",
      "PATCH",
      "QUERY"
    ],
    allowHeaders: [],
    exposeHeaders: [],
    ...options
  };
  const exposeHeadersStr = opts.exposeHeaders?.length ? opts.exposeHeaders.join(",") : void 0;
  const allowHeadersStr = opts.allowHeaders?.length ? opts.allowHeaders.join(",") : void 0;
  const findAllowOrigin = ((optsOrigin) => {
    if (typeof optsOrigin === "string") {
      if (optsOrigin === "*") return () => optsOrigin;
      else return (origin) => optsOrigin === origin ? origin : null;
    } else if (typeof optsOrigin === "function") return optsOrigin;
    else return (origin) => optsOrigin.includes(origin) ? origin : null;
  })(opts.origin);
  const findAllowMethods = ((optsAllowMethods) => {
    if (typeof optsAllowMethods === "function") return async (origin, c) => (await optsAllowMethods(origin, c)).join(",");
    else if (Array.isArray(optsAllowMethods)) {
      const methodsStr = optsAllowMethods.join(",");
      return () => methodsStr;
    } else return () => "";
  })(opts.allowMethods);
  return /* @__PURE__ */ __name(async function cors2(c, next) {
    function set(key, value) {
      c.res.headers.set(key, value);
    }
    __name(set, "set");
    const allowOrigin = await findAllowOrigin(c.req.header("origin") || "", c);
    if (allowOrigin) set("Access-Control-Allow-Origin", allowOrigin);
    if (opts.credentials) set("Access-Control-Allow-Credentials", "true");
    if (exposeHeadersStr) set("Access-Control-Expose-Headers", exposeHeadersStr);
    if (c.req.method === "OPTIONS") {
      if (opts.origin !== "*") c.res.headers.append("Vary", "Origin");
      if (opts.maxAge != null) set("Access-Control-Max-Age", opts.maxAge.toString());
      const allowMethods = await findAllowMethods(c.req.header("origin") || "", c);
      if (allowMethods) set("Access-Control-Allow-Methods", allowMethods);
      let headersStr = allowHeadersStr;
      if (!headersStr) {
        const requestHeaders = c.req.header("Access-Control-Request-Headers");
        if (requestHeaders) headersStr = requestHeaders.split(",").map((h) => h.trim()).join(",");
      }
      if (headersStr) {
        set("Access-Control-Allow-Headers", headersStr);
        c.res.headers.append("Vary", "Access-Control-Request-Headers");
      }
      c.res.headers.delete("Content-Length");
      c.res.headers.delete("Content-Type");
      return new Response(null, {
        headers: c.res.headers,
        status: 204,
        statusText: "No Content"
      });
    }
    await next();
    if (opts.origin !== "*") c.header("Vary", "Origin", { append: true });
  }, "cors");
}, "cors");

// src/lib/crypto.ts
var encoder = new TextEncoder();
var decoder = new TextDecoder();
function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
__name(toBase64Url, "toBase64Url");
function fromBase64Url(input) {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - input.length % 4) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
__name(fromBase64Url, "fromBase64Url");
function randomToken(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}
__name(randomToken, "randomToken");
function randomOtpDigits(length = 6) {
  const digits = [];
  const buf = new Uint8Array(1);
  while (digits.length < length) {
    crypto.getRandomValues(buf);
    if (buf[0] < 250) {
      digits.push(String(buf[0] % 10));
    }
  }
  return digits.join("");
}
__name(randomOtpDigits, "randomOtpDigits");
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256Hex, "sha256Hex");
function constantTimeEqual(a, b) {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}
__name(constantTimeEqual, "constantTimeEqual");
async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}
__name(importHmacKey, "importHmacKey");
async function signJwt(claims, secret, ttlSeconds = 3600) {
  const now = Math.floor(Date.now() / 1e3);
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        sub: claims.sub,
        sid: claims.sid,
        role: claims.role,
        iat: now,
        exp: now + ttlSeconds
      })
    )
  );
  const signingInput = `${header}.${payload}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
}
__name(signJwt, "signJwt");
async function verifyJwt(token, secret) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      encoder.encode(`${headerB64}.${payloadB64}`)
    );
    if (!ok) return null;
    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64)));
    const now = Math.floor(Date.now() / 1e3);
    if (!payload.sub || !payload.sid || !payload.exp || payload.exp <= now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
__name(verifyJwt, "verifyJwt");
function normalizePhoneE164(raw2) {
  const cleaned = raw2.replace(/[\s\-().]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return null;
}
__name(normalizePhoneE164, "normalizePhoneE164");

// src/routes/health.ts
var healthRoutes = new Hono3();
healthRoutes.get("/", async (c) => {
  const checks = {
    d1: "error",
    kv: "error",
    r2: "fallback_d1_blobs",
    redis: c.env.REDIS_URL ? "configured" : "edge_kv"
  };
  let tableCount = 0;
  try {
    const res = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
    ).first();
    if (res && Number(res.cnt) > 0) {
      checks.d1 = "ok";
      tableCount = Number(res.cnt);
    }
  } catch {
    checks.d1 = "error";
  }
  if (c.env.MEDIA) {
    try {
      await c.env.MEDIA.list({ limit: 1 });
      checks.r2 = "ok";
    } catch {
      checks.r2 = "error";
    }
  } else if (checks.d1 === "ok") {
    checks.r2 = "d1_blob_fallback";
  }
  try {
    await c.env.KV.get("__health__");
    checks.kv = "ok";
    if (c.env.REDIS_URL) checks.redis = "ok";
  } catch {
    checks.kv = "error";
  }
  const healthy = checks.d1 === "ok" && checks.kv === "ok" && checks.r2 !== "error";
  return c.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "orbit-api",
      env: c.env.APP_ENV || "development",
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      tables: tableCount,
      storageBackend: c.env.STORAGE_BACKEND || (c.env.MEDIA ? "cloudflare-r2" : "cloudflare-d1-blobs"),
      checks
    },
    healthy ? 200 : 503
  );
});

// node_modules/zod/v3/external.js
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

// node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  __name(assertIs, "assertIs");
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  __name(assertNever, "assertNever");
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
  __name(joinValues, "joinValues");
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
var getParsedType = /* @__PURE__ */ __name((data) => {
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
}, "getParsedType");

// node_modules/zod/v3/ZodError.js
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
var quotelessJson = /* @__PURE__ */ __name((obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
}, "quotelessJson");
var ZodError = class _ZodError extends Error {
  static {
    __name(this, "ZodError");
  }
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
    const processError = /* @__PURE__ */ __name((error) => {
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
    }, "processError");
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

// node_modules/zod/v3/locales/en.js
var errorMap = /* @__PURE__ */ __name((issue, _ctx) => {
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
}, "errorMap");
var en_default = errorMap;

// node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
__name(setErrorMap, "setErrorMap");
function getErrorMap() {
  return overrideErrorMap;
}
__name(getErrorMap, "getErrorMap");

// node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = /* @__PURE__ */ __name((params) => {
  const { data, path, errorMaps, issueData } = params;
  const fullPath = [...path, ...issueData.path || []];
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
}, "makeIssue");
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
__name(addIssueToContext, "addIssueToContext");
var ParseStatus = class _ParseStatus {
  static {
    __name(this, "ParseStatus");
  }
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
var DIRTY = /* @__PURE__ */ __name((value) => ({ status: "dirty", value }), "DIRTY");
var OK = /* @__PURE__ */ __name((value) => ({ status: "valid", value }), "OK");
var isAborted = /* @__PURE__ */ __name((x) => x.status === "aborted", "isAborted");
var isDirty = /* @__PURE__ */ __name((x) => x.status === "dirty", "isDirty");
var isValid = /* @__PURE__ */ __name((x) => x.status === "valid", "isValid");
var isAsync = /* @__PURE__ */ __name((x) => typeof Promise !== "undefined" && x instanceof Promise, "isAsync");

// node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  static {
    __name(this, "ParseInputLazyPath");
  }
  constructor(parent, value, path, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path;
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
var handleResult = /* @__PURE__ */ __name((ctx, result) => {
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
}, "handleResult");
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = /* @__PURE__ */ __name((iss, ctx) => {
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
  }, "customMap");
  return { errorMap: customMap, description };
}
__name(processCreateParams, "processCreateParams");
var ZodType = class {
  static {
    __name(this, "ZodType");
  }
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
    const getIssueProperties = /* @__PURE__ */ __name((val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    }, "getIssueProperties");
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = /* @__PURE__ */ __name(() => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      }), "setError");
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
      validate: /* @__PURE__ */ __name((data) => this["~validate"](data), "validate")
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
__name(timeRegexSource, "timeRegexSource");
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
__name(timeRegex, "timeRegex");
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
__name(datetimeRegex, "datetimeRegex");
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
__name(isValidIP, "isValidIP");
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
__name(isValidJWT, "isValidJWT");
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
__name(isValidCidr, "isValidCidr");
var ZodString = class _ZodString extends ZodType {
  static {
    __name(this, "ZodString");
  }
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
__name(floatSafeRemainder, "floatSafeRemainder");
var ZodNumber = class _ZodNumber extends ZodType {
  static {
    __name(this, "ZodNumber");
  }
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
  static {
    __name(this, "ZodBigInt");
  }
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
  static {
    __name(this, "ZodBoolean");
  }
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
  static {
    __name(this, "ZodDate");
  }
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
  static {
    __name(this, "ZodSymbol");
  }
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
  static {
    __name(this, "ZodUndefined");
  }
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
  static {
    __name(this, "ZodNull");
  }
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
  static {
    __name(this, "ZodAny");
  }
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
  static {
    __name(this, "ZodUnknown");
  }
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
  static {
    __name(this, "ZodNever");
  }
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
  static {
    __name(this, "ZodVoid");
  }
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
  static {
    __name(this, "ZodArray");
  }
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
      shape: /* @__PURE__ */ __name(() => newShape, "shape")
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
__name(deepPartialify, "deepPartialify");
var ZodObject = class _ZodObject extends ZodType {
  static {
    __name(this, "ZodObject");
  }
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
        errorMap: /* @__PURE__ */ __name((issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }, "errorMap")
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
      shape: /* @__PURE__ */ __name(() => ({
        ...this._def.shape(),
        ...augmentation
      }), "shape")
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
      shape: /* @__PURE__ */ __name(() => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }), "shape"),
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
      shape: /* @__PURE__ */ __name(() => shape, "shape")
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
      shape: /* @__PURE__ */ __name(() => shape, "shape")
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
      shape: /* @__PURE__ */ __name(() => newShape, "shape")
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
      shape: /* @__PURE__ */ __name(() => newShape, "shape")
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: /* @__PURE__ */ __name(() => shape, "shape"),
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: /* @__PURE__ */ __name(() => shape, "shape"),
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
  static {
    __name(this, "ZodUnion");
  }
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
    __name(handleResults, "handleResults");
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
var getDiscriminator = /* @__PURE__ */ __name((type) => {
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
}, "getDiscriminator");
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  static {
    __name(this, "ZodDiscriminatedUnion");
  }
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
__name(mergeValues, "mergeValues");
var ZodIntersection = class extends ZodType {
  static {
    __name(this, "ZodIntersection");
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = /* @__PURE__ */ __name((parsedLeft, parsedRight) => {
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
    }, "handleParsed");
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
  static {
    __name(this, "ZodTuple");
  }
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
  static {
    __name(this, "ZodRecord");
  }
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
  static {
    __name(this, "ZodMap");
  }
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
  static {
    __name(this, "ZodSet");
  }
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
    __name(finalizeSet, "finalizeSet");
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
  static {
    __name(this, "ZodFunction");
  }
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
    __name(makeArgsIssue, "makeArgsIssue");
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
    __name(makeReturnsIssue, "makeReturnsIssue");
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
  static {
    __name(this, "ZodLazy");
  }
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
  static {
    __name(this, "ZodLiteral");
  }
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
__name(createZodEnum, "createZodEnum");
var ZodEnum = class _ZodEnum extends ZodType {
  static {
    __name(this, "ZodEnum");
  }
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
  static {
    __name(this, "ZodNativeEnum");
  }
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
  static {
    __name(this, "ZodPromise");
  }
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
  static {
    __name(this, "ZodEffects");
  }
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
      addIssue: /* @__PURE__ */ __name((arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      }, "addIssue"),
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
      const executeRefinement = /* @__PURE__ */ __name((acc) => {
        const result = effect.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      }, "executeRefinement");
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
  static {
    __name(this, "ZodOptional");
  }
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
  static {
    __name(this, "ZodNullable");
  }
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
  static {
    __name(this, "ZodDefault");
  }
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
  static {
    __name(this, "ZodCatch");
  }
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
  static {
    __name(this, "ZodNaN");
  }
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
var BRAND = /* @__PURE__ */ Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  static {
    __name(this, "ZodBranded");
  }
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
  static {
    __name(this, "ZodPipeline");
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = /* @__PURE__ */ __name(async () => {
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
      }, "handleAsync");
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
  static {
    __name(this, "ZodReadonly");
  }
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = /* @__PURE__ */ __name((data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    }, "freeze");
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
__name(cleanParams, "cleanParams");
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
__name(custom, "custom");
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
var instanceOfType = /* @__PURE__ */ __name((cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params), "instanceOfType");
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
var ostring = /* @__PURE__ */ __name(() => stringType().optional(), "ostring");
var onumber = /* @__PURE__ */ __name(() => numberType().optional(), "onumber");
var oboolean = /* @__PURE__ */ __name(() => booleanType().optional(), "oboolean");
var coerce = {
  string: /* @__PURE__ */ __name(((arg) => ZodString.create({ ...arg, coerce: true })), "string"),
  number: /* @__PURE__ */ __name(((arg) => ZodNumber.create({ ...arg, coerce: true })), "number"),
  boolean: /* @__PURE__ */ __name(((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })), "boolean"),
  bigint: /* @__PURE__ */ __name(((arg) => ZodBigInt.create({ ...arg, coerce: true })), "bigint"),
  date: /* @__PURE__ */ __name(((arg) => ZodDate.create({ ...arg, coerce: true })), "date")
};
var NEVER = INVALID;

// src/lib/otp.ts
var OTP_TTL_SECONDS = 300;
var RATE_LIMIT_WINDOW_SECONDS = 900;
var MAX_REQUESTS_PER_WINDOW = 5;
var COOLDOWN_SECONDS = 25;
async function sendOtpChallenge(env, phoneE164, isDemoAccount, ipHash) {
  const cooldownKey = `otp:cd:${phoneE164}`;
  const rateKey = `otp:rl:${phoneE164}:${ipHash.slice(0, 12)}`;
  if (!isDemoAccount) {
    const inCooldown = await env.KV.get(cooldownKey);
    if (inCooldown) {
      throw new OtpError("Please wait a few seconds before requesting another OTP.", 429, "OTP_COOLDOWN");
    }
    const existingCount = Number(await env.KV.get(rateKey) || "0");
    if (existingCount >= MAX_REQUESTS_PER_WINDOW) {
      throw new OtpError("Too many OTP requests. Please try again in 15 minutes.", 429, "OTP_RATE_LIMITED");
    }
    await env.KV.put(cooldownKey, "1", { expirationTtl: COOLDOWN_SECONDS });
    await env.KV.put(rateKey, String(existingCount + 1), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS });
  }
  const allowDemo = env.ALLOW_DEMO_OTP !== "false";
  const demoCode = env.DEMO_OTP_CODE || "123456";
  const useDemoCode = isDemoAccount && allowDemo;
  const code = useDemoCode ? demoCode : randomOtpDigits(6);
  const salt = randomToken(16);
  const otpHash = await sha256Hex(`${salt}:${code}`);
  const challengeId = `otp_${crypto.randomUUID().replace(/-/g, "")}`;
  const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1e3).toISOString();
  const configuredProvider = env.SMS_PROVIDER || "demo";
  const provider = useDemoCode ? "demo" : configuredProvider;
  await env.DB.prepare(
    `INSERT INTO otp_challenges (id, phone_e164, otp_hash, salt, provider, attempts, max_attempts, ip_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, 0, 5, ?, ?)`
  ).bind(challengeId, phoneE164, otpHash, salt, provider, ipHash, expiresAt).run();
  if (!useDemoCode) {
    await dispatchSms(env, provider, phoneE164, code);
  }
  return {
    challengeId,
    expiresInSeconds: OTP_TTL_SECONDS,
    provider,
    demoHint: useDemoCode || void 0
  };
}
__name(sendOtpChallenge, "sendOtpChallenge");
async function verifyOtpChallenge(env, phoneE164, code, isDemoAccount, challengeId) {
  const allowDemo = env.ALLOW_DEMO_OTP !== "false";
  const demoCode = env.DEMO_OTP_CODE || "123456";
  const query = challengeId ? env.DB.prepare(
    `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, consumed_at
         FROM otp_challenges WHERE id = ? AND phone_e164 = ? LIMIT 1`
  ).bind(challengeId, phoneE164) : env.DB.prepare(
    `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, consumed_at
         FROM otp_challenges WHERE phone_e164 = ? AND consumed_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
  ).bind(phoneE164);
  const row = await query.first();
  if (!row) {
    if (isDemoAccount && allowDemo && constantTimeEqual(code, demoCode)) {
      return true;
    }
    throw new OtpError("OTP expired or not found. Please request a new code.", 400, "OTP_NOT_FOUND");
  }
  if (row.consumed_at) {
    throw new OtpError("This OTP has already been used. Request a new code.", 400, "OTP_USED");
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    throw new OtpError("OTP has expired. Please request a new code.", 400, "OTP_EXPIRED");
  }
  if (row.attempts >= row.max_attempts) {
    throw new OtpError("Maximum verification attempts exceeded. Request a new OTP.", 429, "OTP_LOCKED");
  }
  const candidateHash = await sha256Hex(`${row.salt}:${code}`);
  const matched = constantTimeEqual(candidateHash, row.otp_hash) || isDemoAccount && allowDemo && constantTimeEqual(code, demoCode);
  if (!matched) {
    await env.DB.prepare(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?`).bind(row.id).run();
    return false;
  }
  await env.DB.prepare(
    `UPDATE otp_challenges SET consumed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(row.id).run();
  return true;
}
__name(verifyOtpChallenge, "verifyOtpChallenge");
async function dispatchSms(env, provider, phoneE164, otpCode) {
  if (provider === "msg91" && env.MSG91_AUTH_KEY && env.MSG91_TEMPLATE_ID) {
    const mobile = phoneE164.replace(/^\+/, "");
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile,
        otp: otpCode
      })
    });
    if (!res.ok) {
      throw new OtpError("Unable to dispatch SMS via MSG91", 502, "SMS_DISPATCH_FAILED");
    }
    return;
  }
  if (provider === "twilio" && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER) {
    const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
    const body = new URLSearchParams({
      To: phoneE164,
      From: env.TWILIO_FROM_NUMBER,
      Body: `Your Orbit verification code is ${otpCode}. Valid for 5 minutes. Do not share this code.`
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: body.toString()
      }
    );
    if (!res.ok) {
      throw new OtpError("Unable to dispatch SMS via Twilio", 502, "SMS_DISPATCH_FAILED");
    }
    return;
  }
  if (env.APP_ENV !== "production") {
    console.log(JSON.stringify({ event: "otp_dispatched_dev", phone: phoneE164, otp: otpCode }));
  } else {
    console.log(JSON.stringify({ event: "otp_provider_unconfigured", phoneLast4: phoneE164.slice(-4) }));
  }
}
__name(dispatchSms, "dispatchSms");
var OtpError = class extends Error {
  static {
    __name(this, "OtpError");
  }
  status;
  code;
  constructor(message, status, code) {
    super(message);
    this.name = "OtpError";
    this.status = status;
    this.code = code;
  }
};

// src/lib/scope.ts
var FINANCE_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "procurement", "commercial"]);
var ADMIN_ROLES = /* @__PURE__ */ new Set(["executive", "project_manager"]);
var QC_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "qc", "survey", "safety"]);
var SAFETY_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "safety", "qc"]);
var PASS_APPROVE_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "stores", "procurement"]);
var INVOICE_APPROVE_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "commercial"]);
var STORES_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "stores", "procurement", "site_engineer", "package_manager"]);
var PROCUREMENT_ROLES = /* @__PURE__ */ new Set(["executive", "project_lead", "project_manager", "procurement", "commercial", "stores"]);
function canSeeFinance(role) {
  return FINANCE_ROLES.has(role);
}
__name(canSeeFinance, "canSeeFinance");
function canManageUsers(role) {
  return ADMIN_ROLES.has(role);
}
__name(canManageUsers, "canManageUsers");
function canManageTargetRole(actorRole, targetRole) {
  if (actorRole === "executive") return true;
  if (actorRole === "project_manager") {
    return targetRole !== "executive";
  }
  return false;
}
__name(canManageTargetRole, "canManageTargetRole");
function canVerifyQC(role) {
  return QC_ROLES.has(role);
}
__name(canVerifyQC, "canVerifyQC");
function canManageSafety(role) {
  return SAFETY_ROLES.has(role);
}
__name(canManageSafety, "canManageSafety");
function canApprovePasses(role) {
  return PASS_APPROVE_ROLES.has(role);
}
__name(canApprovePasses, "canApprovePasses");
function canApproveInvoices(role) {
  return INVOICE_APPROVE_ROLES.has(role);
}
__name(canApproveInvoices, "canApproveInvoices");
function canManageStores(role) {
  return STORES_ROLES.has(role);
}
__name(canManageStores, "canManageStores");
function canManageProcurement(role) {
  return PROCUREMENT_ROLES.has(role);
}
__name(canManageProcurement, "canManageProcurement");
function canAccessProject(user, projectId) {
  if (user.role === "executive" || user.role === "project_lead" || user.role === "procurement" || user.role === "commercial") {
    return true;
  }
  return user.projectIds.includes(projectId);
}
__name(canAccessProject, "canAccessProject");
function canDeleteRecord(user, creatorId, projectId) {
  if (projectId && !canAccessProject(user, projectId)) return false;
  if (user.role === "executive" || user.role === "project_lead" || user.role === "project_manager") return true;
  return Boolean(creatorId && creatorId === user.id);
}
__name(canDeleteRecord, "canDeleteRecord");
function stripProjectFinancials(project, allowed) {
  if (allowed) return project;
  const copy = { ...project };
  delete copy.money;
  delete copy.money_budget;
  delete copy.money_spent;
  delete copy.money_committed;
  delete copy.money_likely_cost;
  delete copy.money_bills_waiting;
  return copy;
}
__name(stripProjectFinancials, "stripProjectFinancials");
function stripPurchaseOrderFinancials(po, allowed) {
  if (allowed) return po;
  const copy = { ...po };
  delete copy.total_inr;
  if (typeof copy.lines_json === "string") {
    try {
      const lines = JSON.parse(copy.lines_json);
      const sanitized = lines.map((line) => {
        const clean = { ...line };
        delete clean.rate;
        delete clean.rateInr;
        delete clean.amount;
        delete clean.amountInr;
        delete clean.total;
        delete clean.totalInr;
        return clean;
      });
      copy.lines_json = JSON.stringify(sanitized);
    } catch {
    }
  }
  return copy;
}
__name(stripPurchaseOrderFinancials, "stripPurchaseOrderFinancials");
function stripApprovalFinancials(approval, allowed) {
  if (allowed) return approval;
  const copy = { ...approval };
  delete copy.amount;
  delete copy.price_check_json;
  if (typeof copy.details_json === "string") {
    try {
      const details = JSON.parse(copy.details_json);
      const clean = { ...details };
      delete clean.amount;
      delete clean.rate;
      delete clean.total;
      delete clean.budget;
      copy.details_json = JSON.stringify(clean);
    } catch {
    }
  }
  return copy;
}
__name(stripApprovalFinancials, "stripApprovalFinancials");
function generateSafeCode(prefix) {
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const num = (bytes[0] << 16 | bytes[1] << 8 | bytes[2]) % 9e5;
  const suffix = String(1e5 + num).slice(-4);
  const tag = bytes[2].toString(36).toUpperCase().padStart(2, "0").slice(-2);
  return `${prefix}-${suffix}${tag}`;
}
__name(generateSafeCode, "generateSafeCode");

// src/middleware/auth.ts
function getJwtSecret(env) {
  if (env.JWT_SECRET && env.JWT_SECRET.length >= 16) {
    return env.JWT_SECRET;
  }
  if (env.APP_ENV === "production") {
    throw new Error("JWT_SECRET must be configured as a Cloudflare Worker secret in production");
  }
  return "orbit-local-docker-dev-jwt-secret-change-in-prod";
}
__name(getJwtSecret, "getJwtSecret");
async function loadAuthUser(db, userId) {
  const row = await db.prepare(
    `SELECT id, company_id, org_id, name, initials, title, role, department,
              phone_e164, email, units_label, avatar_key, avatar_url, is_demo_account
       FROM users
       WHERE id = ? AND is_active = 1 AND deleted_at IS NULL
       LIMIT 1`
  ).bind(userId).first();
  if (!row) return null;
  const assignments = await db.prepare(`SELECT project_id, tower_ids_json FROM user_project_assignments WHERE user_id = ?`).bind(userId).all();
  const projectIds = [];
  const towerIds = [];
  for (const a of assignments.results) {
    projectIds.push(a.project_id);
    if (a.tower_ids_json) {
      try {
        const parsed = JSON.parse(a.tower_ids_json);
        for (const t of parsed) towerIds.push(t);
      } catch {
      }
    }
  }
  return {
    id: row.id,
    companyId: row.company_id,
    orgId: row.org_id,
    name: row.name,
    initials: row.initials,
    title: row.title,
    role: row.role,
    department: row.department,
    phoneE164: row.phone_e164,
    email: row.email,
    unitsLabel: row.units_label,
    avatarKey: row.avatar_key,
    avatarUrl: row.avatar_url ?? null,
    isDemoAccount: row.is_demo_account === 1,
    projectIds,
    towerIds,
    canSeeFinance: canSeeFinance(row.role)
  };
}
__name(loadAuthUser, "loadAuthUser");
async function requireAuth(c, next) {
  const header = c.req.header("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) {
    return c.json({ error: "Authentication required", code: "UNAUTHORIZED" }, 401);
  }
  const secret = getJwtSecret(c.env);
  const payload = await verifyJwt(token, secret);
  if (!payload) {
    return c.json({ error: "Invalid or expired access token", code: "TOKEN_INVALID" }, 401);
  }
  const revoked = await c.env.KV.get(`revoked:sid:${payload.sid}`);
  if (revoked) {
    return c.json({ error: "Session has been revoked", code: "SESSION_REVOKED" }, 401);
  }
  const user = await loadAuthUser(c.env.DB, payload.sub);
  if (!user) {
    return c.json({ error: "User account is inactive or removed", code: "USER_INACTIVE" }, 401);
  }
  c.set("auth", user);
  c.set("sessionId", payload.sid);
  await next();
}
__name(requireAuth, "requireAuth");

// src/lib/audit.ts
async function writeAuditLog(db, params) {
  const id = `aud_${crypto.randomUUID().replace(/-/g, "")}`;
  await db.prepare(
    `INSERT INTO audit_logs (id, actor_id, action, entity_kind, entity_id, project_id, before_json, after_json, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    params.actorId,
    params.action,
    params.entityKind,
    params.entityId,
    params.projectId ?? null,
    params.before !== void 0 ? JSON.stringify(params.before) : null,
    params.after !== void 0 ? JSON.stringify(params.after) : null,
    params.ipHash ?? null
  ).run();
}
__name(writeAuditLog, "writeAuditLog");

// src/lib/roles.ts
var ACTIVE_SITE_ROLES = [
  "executive",
  "project_lead",
  "project_manager",
  "qc",
  "safety",
  "site_engineer",
  "stores"
];
var ACTIVE_SET = new Set(ACTIVE_SITE_ROLES);
function isRoleActive(role) {
  return ACTIVE_SET.has(role);
}
__name(isRoleActive, "isRoleActive");

// src/routes/auth.ts
var authRoutes = new Hono3();
var requestOtpSchema = external_exports.object({
  phone: external_exports.string().min(8).max(20),
  turnstileToken: external_exports.string().max(2048).optional()
});
var verifyOtpSchema = external_exports.object({
  phone: external_exports.string().min(8).max(20),
  otp: external_exports.string().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
  challengeId: external_exports.string().optional(),
  devicePlatform: external_exports.enum(["android", "ios", "web"]).optional(),
  deviceName: external_exports.string().max(120).optional()
});
var refreshSchema = external_exports.object({
  refreshToken: external_exports.string().min(20)
});
var ACCESS_TTL_SECONDS = 3600;
var REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30;
authRoutes.post("/request-otp", async (c) => {
  const parsed = requestOtpSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Enter a valid mobile number with country code.", code: "INVALID_PHONE" }, 400);
  }
  const phoneE164 = normalizePhoneE164(parsed.data.phone);
  if (!phoneE164) {
    return c.json({ error: "Use a valid E.164 mobile number (e.g. +919000000001).", code: "INVALID_PHONE" }, 400);
  }
  if (c.env.TURNSTILE_SECRET_KEY && parsed.data.turnstileToken) {
    const verifyRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: c.env.TURNSTILE_SECRET_KEY,
        response: parsed.data.turnstileToken,
        remoteip: c.req.header("cf-connecting-ip") || ""
      })
    }).catch(() => null);
    const verifyJson = verifyRes ? await verifyRes.json().catch(() => null) : null;
    if (!verifyJson?.success) {
      return c.json({ error: "Bot verification failed. Please retry.", code: "TURNSTILE_FAILED" }, 403);
    }
  }
  const user = await c.env.DB.prepare(
    `SELECT id, name, role, is_demo_account FROM users
     WHERE phone_e164 = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`
  ).bind(phoneE164).first();
  if (!user) {
    return c.json(
      {
        error: "This mobile number is not onboarded yet. Ask your project admin to add your number.",
        code: "NUMBER_NOT_REGISTERED"
      },
      403
    );
  }
  if (!isRoleActive(user.role)) {
    return c.json(
      {
        error: "This role is scheduled for Phase 2 rollout and is currently paused. Contact your Orbit administrator.",
        code: "ROLE_DEFERRED"
      },
      403
    );
  }
  try {
    const dispatch = await sendOtpChallenge(
      c.env,
      phoneE164,
      user.is_demo_account === 1,
      c.get("ipHash")
    );
    return c.json({
      ok: true,
      phoneE164,
      challengeId: dispatch.challengeId,
      expiresInSeconds: dispatch.expiresInSeconds,
      provider: dispatch.provider,
      isDemoAccount: user.is_demo_account === 1
    });
  } catch (err) {
    if (err instanceof OtpError) {
      return c.json({ error: err.message, code: err.code }, err.status);
    }
    throw err;
  }
});
authRoutes.post("/verify-otp", async (c) => {
  const parsed = verifyOtpSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Enter a valid mobile number and 6-digit OTP.", code: "INVALID_INPUT" }, 400);
  }
  const phoneE164 = normalizePhoneE164(parsed.data.phone);
  if (!phoneE164) {
    return c.json({ error: "Invalid mobile number format.", code: "INVALID_PHONE" }, 400);
  }
  const userRow = await c.env.DB.prepare(
    `SELECT id, role, is_demo_account FROM users
     WHERE phone_e164 = ? AND is_active = 1 AND deleted_at IS NULL LIMIT 1`
  ).bind(phoneE164).first();
  if (!userRow) {
    return c.json({ error: "Account not found or inactive.", code: "NUMBER_NOT_REGISTERED" }, 403);
  }
  try {
    const valid = await verifyOtpChallenge(
      c.env,
      phoneE164,
      parsed.data.otp,
      userRow.is_demo_account === 1,
      parsed.data.challengeId
    );
    if (!valid) {
      return c.json({ error: "Incorrect OTP. Please check and try again.", code: "OTP_INVALID" }, 401);
    }
  } catch (err) {
    if (err instanceof OtpError) {
      return c.json({ error: err.message, code: err.code }, err.status);
    }
    throw err;
  }
  const sessionId = `ses_${crypto.randomUUID().replace(/-/g, "")}`;
  const refreshToken = randomToken(40);
  const refreshHash = await sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1e3).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_platform, device_name, ip_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      sessionId,
      userRow.id,
      refreshHash,
      parsed.data.devicePlatform || "web",
      parsed.data.deviceName || null,
      c.get("ipHash"),
      expiresAt
    ),
    c.env.DB.prepare(
      `UPDATE users SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
    ).bind(userRow.id)
  ]);
  const accessToken = await signJwt(
    { sub: userRow.id, sid: sessionId, role: userRow.role },
    getJwtSecret(c.env),
    ACCESS_TTL_SECONDS
  );
  const user = await loadAuthUser(c.env.DB, userRow.id);
  await writeAuditLog(c.env.DB, {
    actorId: userRow.id,
    action: "auth.login",
    entityKind: "session",
    entityId: sessionId,
    ipHash: c.get("ipHash")
  });
  return c.json({
    accessToken,
    refreshToken,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    user
  });
});
authRoutes.post("/refresh", async (c) => {
  const parsed = refreshSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Refresh token is required.", code: "INVALID_INPUT" }, 400);
  }
  const hash = await sha256Hex(parsed.data.refreshToken);
  const session = await c.env.DB.prepare(
    `SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? LIMIT 1`
  ).bind(hash).first();
  if (!session || session.revoked_at || new Date(session.expires_at).getTime() < Date.now()) {
    return c.json({ error: "Session expired. Please sign in again.", code: "SESSION_EXPIRED" }, 401);
  }
  const user = await loadAuthUser(c.env.DB, session.user_id);
  if (!user) {
    return c.json({ error: "Account inactive.", code: "USER_INACTIVE" }, 401);
  }
  const nextRefresh = randomToken(40);
  const nextHash = await sha256Hex(nextRefresh);
  const nextExpires = new Date(Date.now() + REFRESH_TTL_SECONDS * 1e3).toISOString();
  await c.env.DB.prepare(
    `UPDATE sessions SET refresh_token_hash = ?, expires_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`
  ).bind(nextHash, nextExpires, session.id).run();
  const accessToken = await signJwt(
    { sub: user.id, sid: session.id, role: user.role },
    getJwtSecret(c.env),
    ACCESS_TTL_SECONDS
  );
  return c.json({
    accessToken,
    refreshToken: nextRefresh,
    expiresInSeconds: ACCESS_TTL_SECONDS,
    user
  });
});
authRoutes.post("/logout", requireAuth, async (c) => {
  const user = c.get("auth");
  const currentSid = c.get("sessionId");
  const body = await c.req.json().catch(() => ({}));
  if (currentSid) {
    await c.env.DB.prepare(
      `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND user_id = ?`
    ).bind(currentSid, user.id).run();
    await c.env.KV.put(`revoked:sid:${currentSid}`, "1", { expirationTtl: ACCESS_TTL_SECONDS + 60 });
  }
  if (body.refreshToken) {
    const hash = await sha256Hex(body.refreshToken);
    const row = await c.env.DB.prepare(`SELECT id FROM sessions WHERE refresh_token_hash = ? AND user_id = ?`).bind(hash, user.id).first();
    if (row && row.id !== currentSid) {
      await c.env.DB.prepare(
        `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
      ).bind(row.id).run();
      await c.env.KV.put(`revoked:sid:${row.id}`, "1", { expirationTtl: ACCESS_TTL_SECONDS + 60 });
    }
  }
  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: "auth.logout",
    entityKind: "user",
    entityId: user.id,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true });
});
authRoutes.get("/me", requireAuth, (c) => {
  return c.json({ user: c.get("auth") });
});
authRoutes.get("/demo-accounts", async (c) => {
  if (c.env.ALLOW_DEMO_OTP === "false") {
    return c.json({ enabled: false, accounts: [] });
  }
  const cfCache = typeof caches !== "undefined" && "default" in caches ? caches.default : null;
  const cacheReq = new Request(c.req.url, { method: "GET" });
  if (cfCache) {
    const cached = await cfCache.match(cacheReq);
    if (cached) return cached;
  }
  const placeholders = ACTIVE_SITE_ROLES.map(() => "?").join(", ");
  const rows = await c.env.DB.prepare(
    `SELECT id, name, title, role, department, phone_e164, units_label
     FROM users
     WHERE is_demo_account = 1 AND is_active = 1 AND deleted_at IS NULL
       AND role IN (${placeholders})
     ORDER BY phone_e164 ASC`
  ).bind(...ACTIVE_SITE_ROLES).all();
  const payload = {
    enabled: true,
    seedOtpHint: c.env.DEMO_OTP_CODE || "123456",
    activeRoles: ACTIVE_SITE_ROLES,
    accounts: rows.results
  };
  const resp = c.json(payload);
  resp.headers.set("Cache-Control", "public, max-age=60");
  if (cfCache) {
    c.executionCtx?.waitUntil(cfCache.put(cacheReq, resp.clone()));
  }
  return resp;
});

// src/routes/admin.ts
var adminRoutes = new Hono3();
adminRoutes.use("*", requireAuth);
var roleEnum = external_exports.enum([
  "executive",
  "project_lead",
  "project_manager",
  "site_engineer",
  "qc",
  "survey",
  "stores",
  "procurement",
  "commercial",
  "package_manager",
  "safety",
  "contractor",
  "consultant"
]);
var createUserSchema = external_exports.object({
  name: external_exports.string().min(2).max(100),
  phone: external_exports.string().min(8).max(20),
  title: external_exports.string().min(2).max(100),
  role: roleEnum,
  department: external_exports.string().min(2).max(80).default("Operations"),
  orgId: external_exports.string().nullable().optional(),
  email: external_exports.string().email().nullable().optional(),
  unitsLabel: external_exports.string().max(120).nullable().optional(),
  responsibility: external_exports.string().max(200).nullable().optional(),
  avatarUrl: external_exports.string().max(500).nullable().optional(),
  projectIds: external_exports.array(external_exports.string()).default([]),
  towerIds: external_exports.array(external_exports.string()).optional(),
  isDemoAccount: external_exports.boolean().optional()
});
var updateUserSchema = createUserSchema.partial().extend({
  isActive: external_exports.boolean().optional()
});
var orgSchema = external_exports.object({
  type: external_exports.enum(["internal", "contractor", "consultant", "vendor"]),
  name: external_exports.string().min(2).max(120),
  discipline: external_exports.string().max(120).default(""),
  contactName: external_exports.string().max(100).default(""),
  phone: external_exports.string().max(24).default(""),
  email: external_exports.string().email().nullable().optional(),
  taxId: external_exports.string().max(40).nullable().optional(),
  address: external_exports.string().max(240).nullable().optional(),
  notes: external_exports.string().max(400).nullable().optional()
});
function makeInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "OR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
__name(makeInitials, "makeInitials");
async function revokeAllUserSessions(db, kv, userId) {
  const activeSessions = await db.prepare(`SELECT id FROM sessions WHERE user_id = ? AND revoked_at IS NULL`).bind(userId).all();
  await db.prepare(
    `UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE user_id = ? AND revoked_at IS NULL`
  ).bind(userId).run();
  await Promise.all(
    activeSessions.results.map((s) => kv.put(`revoked:sid:${s.id}`, "1", { expirationTtl: 3660 }))
  );
}
__name(revokeAllUserSessions, "revokeAllUserSessions");
adminRoutes.get("/users", async (c) => {
  const actor = c.get("auth");
  const isAdmin = canManageUsers(actor.role);
  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.company_id, u.org_id, u.name, u.initials, u.title, u.role, u.department,
            u.phone_e164, u.email, u.responsibility, u.units_label, u.avatar_key, u.avatar_url,
            u.is_active, u.is_demo_account, u.last_login_at, u.created_at
     FROM users u
     WHERE u.company_id = ? AND u.deleted_at IS NULL
     ORDER BY u.name ASC`
  ).bind(actor.companyId).all();
  const assignments = await c.env.DB.prepare(
    `SELECT user_id, project_id, tower_ids_json FROM user_project_assignments`
  ).all();
  const byUser = /* @__PURE__ */ new Map();
  for (const a of assignments.results) {
    const entry = byUser.get(a.user_id) || { projectIds: [], towerIds: [] };
    entry.projectIds.push(a.project_id);
    if (a.tower_ids_json) {
      try {
        entry.towerIds.push(...JSON.parse(a.tower_ids_json));
      } catch {
      }
    }
    byUser.set(a.user_id, entry);
  }
  const users = rows.results.map((r) => {
    const map = byUser.get(String(r.id)) || { projectIds: [], towerIds: [] };
    const base = {
      id: r.id,
      company_id: r.company_id,
      org_id: r.org_id,
      name: r.name,
      initials: r.initials,
      title: r.title,
      role: r.role,
      department: r.department,
      responsibility: r.responsibility,
      units_label: r.units_label,
      avatar_key: r.avatar_key,
      avatar_url: r.avatar_url,
      isActive: r.is_active === 1,
      projectIds: map.projectIds,
      towerIds: map.towerIds
    };
    if (!isAdmin && String(r.id) !== actor.id) {
      return base;
    }
    return {
      ...base,
      phone_e164: r.phone_e164,
      email: r.email,
      isDemoAccount: r.is_demo_account === 1,
      last_login_at: r.last_login_at,
      created_at: r.created_at
    };
  });
  return c.json({ users });
});
adminRoutes.post("/users", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Only Executives and Project Managers can onboard users.", code: "FORBIDDEN" }, 403);
  }
  const parsed = createUserSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid user data", code: "VALIDATION_ERROR" }, 400);
  }
  if (!canManageTargetRole(actor.role, parsed.data.role)) {
    return c.json({ error: "Only Executives can create Executive accounts.", code: "FORBIDDEN" }, 403);
  }
  const phoneE164 = normalizePhoneE164(parsed.data.phone);
  if (!phoneE164) {
    return c.json({ error: "Enter a valid E.164 mobile number.", code: "INVALID_PHONE" }, 400);
  }
  const existing = await c.env.DB.prepare(`SELECT id FROM users WHERE phone_e164 = ? AND deleted_at IS NULL`).bind(phoneE164).first();
  if (existing) {
    return c.json({ error: "A user with this mobile number already exists.", code: "PHONE_EXISTS" }, 409);
  }
  const id = `u-${crypto.randomUUID().slice(0, 8)}`;
  const initials = makeInitials(parsed.data.name);
  const isDemo = actor.role === "executive" && parsed.data.isDemoAccount ? 1 : 0;
  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO users (id, company_id, org_id, name, initials, title, role, department, phone_e164, email, responsibility, units_label, avatar_url, is_active, is_demo_account)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).bind(
      id,
      actor.companyId,
      parsed.data.orgId ?? null,
      parsed.data.name.trim(),
      initials,
      parsed.data.title.trim(),
      parsed.data.role,
      parsed.data.department.trim(),
      phoneE164,
      parsed.data.email ?? null,
      parsed.data.responsibility ?? null,
      parsed.data.unitsLabel ?? null,
      parsed.data.avatarUrl ?? null,
      isDemo
    )
  ];
  const towersJson = parsed.data.towerIds?.length ? JSON.stringify(parsed.data.towerIds) : null;
  for (const pid of parsed.data.projectIds) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR REPLACE INTO user_project_assignments (user_id, project_id, tower_ids_json) VALUES (?, ?, ?)`
      ).bind(id, pid, towersJson)
    );
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "user.create",
    entityKind: "user",
    entityId: id,
    after: { ...parsed.data, phoneE164 },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, phoneE164, initials, ...parsed.data }, 201);
});
adminRoutes.patch("/users/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const targetId = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM users WHERE id = ? AND deleted_at IS NULL`).bind(targetId).first();
  if (!existing) {
    return c.json({ error: "User not found", code: "NOT_FOUND" }, 404);
  }
  if (!canManageTargetRole(actor.role, String(existing.role))) {
    return c.json({ error: "Only Executives can modify Executive accounts.", code: "FORBIDDEN" }, 403);
  }
  const parsed = updateUserSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid update", code: "VALIDATION_ERROR" }, 400);
  }
  const data = parsed.data;
  if (data.role && !canManageTargetRole(actor.role, data.role)) {
    return c.json({ error: "Only Executives can assign the Executive role.", code: "FORBIDDEN" }, 403);
  }
  let phoneE164 = String(existing.phone_e164);
  if (data.phone) {
    const normalized = normalizePhoneE164(data.phone);
    if (!normalized) {
      return c.json({ error: "Invalid mobile number format.", code: "INVALID_PHONE" }, 400);
    }
    if (normalized !== phoneE164) {
      const dup = await c.env.DB.prepare(
        `SELECT id FROM users WHERE phone_e164 = ? AND id != ? AND deleted_at IS NULL`
      ).bind(normalized, targetId).first();
      if (dup) {
        return c.json({ error: "Another user already uses this mobile number.", code: "PHONE_EXISTS" }, 409);
      }
    }
    phoneE164 = normalized;
  }
  const name = data.name?.trim() || String(existing.name);
  const stmts = [
    c.env.DB.prepare(
      `UPDATE users
       SET name = ?, initials = ?, title = ?, role = ?, department = ?, org_id = ?,
           phone_e164 = ?, email = ?, responsibility = ?, units_label = ?, avatar_url = ?, is_active = ?
       WHERE id = ?`
    ).bind(
      name,
      makeInitials(name),
      data.title?.trim() ?? existing.title,
      data.role ?? existing.role,
      data.department?.trim() ?? existing.department,
      data.orgId !== void 0 ? data.orgId : existing.org_id,
      phoneE164,
      data.email !== void 0 ? data.email : existing.email,
      data.responsibility !== void 0 ? data.responsibility : existing.responsibility,
      data.unitsLabel !== void 0 ? data.unitsLabel : existing.units_label,
      data.avatarUrl !== void 0 ? data.avatarUrl : existing.avatar_url,
      data.isActive !== void 0 ? data.isActive ? 1 : 0 : existing.is_active,
      targetId
    )
  ];
  if (data.projectIds) {
    stmts.push(c.env.DB.prepare(`DELETE FROM user_project_assignments WHERE user_id = ?`).bind(targetId));
    const towersJson = data.towerIds?.length ? JSON.stringify(data.towerIds) : null;
    for (const pid of data.projectIds) {
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO user_project_assignments (user_id, project_id, tower_ids_json) VALUES (?, ?, ?)`
        ).bind(targetId, pid, towersJson)
      );
    }
  }
  await c.env.DB.batch(stmts);
  if (data.isActive === false) {
    await revokeAllUserSessions(c.env.DB, c.env.KV, targetId);
  }
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "user.update",
    entityKind: "user",
    entityId: targetId,
    before: existing,
    after: data,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id: targetId, phoneE164 });
});
adminRoutes.delete("/users/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const targetId = c.req.param("id");
  if (targetId === actor.id) {
    return c.json({ error: "You cannot delete your own account.", code: "SELF_DELETE" }, 400);
  }
  const existing = await c.env.DB.prepare(`SELECT id, role, phone_e164 FROM users WHERE id = ? AND deleted_at IS NULL`).bind(targetId).first();
  if (!existing) {
    return c.json({ error: "User not found", code: "NOT_FOUND" }, 404);
  }
  if (!canManageTargetRole(actor.role, existing.role)) {
    return c.json({ error: "Only Executives can delete Executive accounts.", code: "FORBIDDEN" }, 403);
  }
  const archivedPhone = `deleted:${Date.now()}:${existing.phone_e164}`;
  await c.env.DB.prepare(
    `UPDATE users SET is_active = 0, phone_e164 = ?, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(archivedPhone, targetId).run();
  await revokeAllUserSessions(c.env.DB, c.env.KV, targetId);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "user.delete",
    entityKind: "user",
    entityId: targetId,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id: targetId });
});
adminRoutes.get("/orgs", async (c) => {
  const actor = c.get("auth");
  const isAdmin = canManageUsers(actor.role) || actor.canSeeFinance;
  const rows = await c.env.DB.prepare(
    `SELECT * FROM organizations WHERE company_id = ? AND deleted_at IS NULL ORDER BY type, name ASC`
  ).bind(actor.companyId).all();
  const organizations = isAdmin ? rows.results : rows.results.map((o) => ({
    id: o.id,
    company_id: o.company_id,
    type: o.type,
    name: o.name,
    discipline: o.discipline,
    contact_name: o.contact_name,
    is_active: o.is_active
  }));
  return c.json({ organizations });
});
adminRoutes.post("/orgs", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const parsed = orgSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid org", code: "VALIDATION_ERROR" }, 400);
  }
  const normalizedPhone = parsed.data.phone ? normalizePhoneE164(parsed.data.phone) || parsed.data.phone.trim() : "";
  const id = `o-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.DB.prepare(
    `INSERT INTO organizations (id, company_id, type, name, discipline, contact_name, phone_e164, email, tax_id, address, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    actor.companyId,
    parsed.data.type,
    parsed.data.name.trim(),
    parsed.data.discipline.trim(),
    parsed.data.contactName.trim(),
    normalizedPhone,
    parsed.data.email ?? null,
    parsed.data.taxId ?? null,
    parsed.data.address ?? null,
    parsed.data.notes ?? null
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "org.create",
    entityKind: "organization",
    entityId: id,
    after: { ...parsed.data, phone: normalizedPhone },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, ...parsed.data, phone: normalizedPhone }, 201);
});
adminRoutes.patch("/orgs/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM organizations WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Organization not found", code: "NOT_FOUND" }, 404);
  const parsed = orgSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid input", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  const normalizedPhone = d.phone !== void 0 ? normalizePhoneE164(d.phone) || d.phone.trim() : existing.phone_e164;
  await c.env.DB.prepare(
    `UPDATE organizations
     SET type = ?, name = ?, discipline = ?, contact_name = ?, phone_e164 = ?, email = ?, tax_id = ?, address = ?, notes = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`
  ).bind(
    d.type ?? existing.type,
    d.name?.trim() ?? existing.name,
    d.discipline?.trim() ?? existing.discipline,
    d.contactName?.trim() ?? existing.contact_name,
    normalizedPhone,
    d.email !== void 0 ? d.email : existing.email,
    d.taxId !== void 0 ? d.taxId : existing.tax_id,
    d.address !== void 0 ? d.address : existing.address,
    d.notes !== void 0 ? d.notes : existing.notes,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "org.update",
    entityKind: "organization",
    entityId: id,
    before: existing,
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
adminRoutes.delete("/orgs/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageUsers(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const id = c.req.param("id");
  await c.env.DB.prepare(
    `UPDATE organizations SET is_active = 0, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "org.delete",
    entityKind: "organization",
    entityId: id,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});

// src/lib/syncVersion.ts
var SYNC_KEY_PREFIX = "orbit:sync_ver:";
async function getSyncVersion(env, companyId) {
  try {
    const val = await env.KV?.get(`${SYNC_KEY_PREFIX}${companyId}`);
    return val || "1";
  } catch {
    return "1";
  }
}
__name(getSyncVersion, "getSyncVersion");
async function bumpSyncVersion(env, companyId) {
  const next = String(Date.now());
  try {
    await env.KV?.put(`${SYNC_KEY_PREFIX}${companyId}`, next, { expirationTtl: 60 * 60 * 24 * 30 });
  } catch {
  }
  return next;
}
__name(bumpSyncVersion, "bumpSyncVersion");
async function notifyProjectRoles(db, opts) {
  if (!opts.roles.length) return;
  const placeholders = opts.roles.map(() => "?").join(", ");
  const res = await db.prepare(
    `SELECT DISTINCT u.id FROM users u
       LEFT JOIN user_project_assignments upa ON upa.user_id = u.id
       WHERE u.is_active = 1 AND u.deleted_at IS NULL
         AND u.role IN (${placeholders})
         AND u.id != ?
         AND (u.role IN ('executive', 'project_lead') OR upa.project_id = ?)`
  ).bind(...opts.roles, opts.actorId, opts.projectId).all();
  if (!res.results.length) return;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stmts = res.results.map(
    (u) => db.prepare(
      `INSERT INTO notifications (id, user_id, kind, title, body, entity_kind, entity_id, project_id, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(
      `n-${crypto.randomUUID().slice(0, 10)}`,
      u.id,
      opts.kind,
      opts.title,
      opts.body,
      opts.entityKind ?? null,
      opts.entityId ?? null,
      opts.projectId,
      now
    )
  );
  await db.batch(stmts);
}
__name(notifyProjectRoles, "notifyProjectRoles");

// src/routes/bootstrap.ts
var bootstrapRoutes = new Hono3();
bootstrapRoutes.use("*", requireAuth);
bootstrapRoutes.get("/version", async (c) => {
  const user = c.get("auth");
  const version = await getSyncVersion(c.env, user.companyId);
  const etag = `"sync-${user.companyId}-${version}"`;
  if (c.req.header("If-None-Match") === etag) {
    return c.body(null, 304);
  }
  c.header("ETag", etag);
  c.header("Cache-Control", "no-cache");
  return c.json({ version, syncedAt: (/* @__PURE__ */ new Date()).toISOString() });
});
bootstrapRoutes.get("/", async (c) => {
  const user = c.get("auth");
  const db = c.env.DB;
  const since = c.req.query("since") || null;
  const isGlobal = user.role === "executive" || user.role === "project_lead" || user.role === "procurement" || user.role === "commercial";
  const isAdmin = canManageUsers(user.role);
  const allProjectsRes = await db.prepare(`SELECT * FROM projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`).bind(user.companyId).all();
  const scopedProjects = allProjectsRes.results.filter((p) => canAccessProject(user, String(p.id))).map((p) => stripProjectFinancials(p, user.canSeeFinance));
  const pids = scopedProjects.map((p) => String(p.id));
  const hasProjects = pids.length > 0;
  const placeholders = pids.map(() => "?").join(", ");
  const queryScoped = /* @__PURE__ */ __name(async (baseTable, opts) => {
    if (!hasProjects && !isGlobal && !opts?.allowNullProject) return [];
    const conds = [];
    const params = [];
    if (!opts?.noSoftDelete) conds.push("deleted_at IS NULL");
    if (!isGlobal && hasProjects) {
      conds.push(
        opts?.allowNullProject ? `(project_id IS NULL OR project_id IN (${placeholders}))` : `project_id IN (${placeholders})`
      );
      params.push(...pids);
    } else if (!isGlobal && opts?.allowNullProject) {
      conds.push("project_id IS NULL");
    }
    if (since && opts?.updatedCol) {
      conds.push(`${opts.updatedCol} >= ?`);
      params.push(since);
    }
    if (opts?.whereExtra) conds.push(opts.whereExtra);
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const order2 = opts?.orderBy ? `ORDER BY ${opts.orderBy}` : "";
    const limit = opts?.limit ? `LIMIT ${opts.limit}` : "";
    const sql = `SELECT * FROM ${baseTable} ${where} ${order2} ${limit}`;
    const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const res = await stmt.all();
    return res.results;
  }, "queryScoped");
  const [
    company,
    orgsRes,
    usersRes,
    userAssignmentsRes,
    zones,
    workPackages,
    milestones,
    stageDefs,
    units,
    unitStages,
    inspections,
    tasks,
    issues,
    rfis,
    ncrs,
    approvals,
    dailyReports,
    siteUpdates,
    commentsRes,
    boqItems,
    materialStock,
    storeRequests,
    issueNotes,
    materialUses,
    materialReturns,
    passes,
    indents,
    materialRequests,
    purchaseOrders,
    deliveries,
    goodsReceipts,
    reconciliations,
    invoices,
    weekPlans,
    headcounts,
    safetyInspections,
    attachments,
    reportSnapshots,
    realxImports,
    auditLogsRes,
    conversationsRes,
    conversationMembersRes,
    messagesRes,
    notificationsRes
  ] = await Promise.all([
    db.prepare(`SELECT * FROM companies WHERE id = ? LIMIT 1`).bind(user.companyId).first(),
    db.prepare(`SELECT * FROM organizations WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`).bind(user.companyId).all(),
    db.prepare(
      `SELECT id, company_id, org_id, name, initials, title, role, department, phone_e164,
                email, responsibility, units_label, avatar_key, avatar_url, is_active, is_demo_account
         FROM users WHERE company_id = ? AND deleted_at IS NULL ORDER BY name`
    ).bind(user.companyId).all(),
    db.prepare(`SELECT user_id, project_id, tower_ids_json FROM user_project_assignments`).all(),
    queryScoped("zones", { noSoftDelete: true, orderBy: "sort_order ASC" }),
    queryScoped("work_packages"),
    queryScoped("milestones", { noSoftDelete: true }),
    queryScoped("stage_defs", { noSoftDelete: true, orderBy: "stage_order ASC" }),
    queryScoped("units", { updatedCol: "updated_at" }),
    queryScoped("unit_stages", { noSoftDelete: true, updatedCol: "updated_at" }),
    queryScoped("inspections", { orderBy: "requested_at DESC", limit: 350, updatedCol: "updated_at" }),
    queryScoped("tasks", { orderBy: "created_at DESC", limit: 350, updatedCol: "updated_at" }),
    queryScoped("issues", { orderBy: "created_at DESC", limit: 250, updatedCol: "updated_at" }),
    queryScoped("rfis", { orderBy: "created_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("ncrs", { orderBy: "created_at DESC", limit: 250, updatedCol: "updated_at" }),
    queryScoped("approvals", { orderBy: "created_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("daily_reports", { orderBy: "report_date DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("site_updates", { orderBy: "at DESC", limit: 200, updatedCol: "updated_at" }),
    db.prepare(`SELECT * FROM comments WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 400`).all(),
    queryScoped("boq_items"),
    queryScoped("material_stock", { noSoftDelete: true }),
    queryScoped("store_requests", { orderBy: "requested_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("issue_notes", { orderBy: "at DESC", limit: 200 }),
    queryScoped("material_uses", { orderBy: "at DESC", limit: 200 }),
    queryScoped("material_returns", { orderBy: "at DESC", limit: 200 }),
    queryScoped("material_passes", { orderBy: "created_at DESC", limit: 250, updatedCol: "updated_at" }),
    queryScoped("indents", { orderBy: "raised_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("material_requests", { orderBy: "created_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("purchase_orders", { orderBy: "created_at DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("deliveries", { orderBy: "expected_date DESC", limit: 200, updatedCol: "updated_at" }),
    queryScoped("goods_receipts", { orderBy: "at DESC", limit: 200 }),
    user.canSeeFinance ? queryScoped("reconciliations", { orderBy: "prepared_at DESC", limit: 200, updatedCol: "updated_at" }) : Promise.resolve([]),
    user.canSeeFinance ? queryScoped("invoices", { orderBy: "created_at DESC", limit: 200, updatedCol: "updated_at" }) : Promise.resolve([]),
    queryScoped("week_plans", { orderBy: "posted_at DESC", limit: 100 }),
    queryScoped("headcounts", { noSoftDelete: true, orderBy: "count_date DESC", limit: 100 }),
    queryScoped("safety_inspections", { orderBy: "created_at DESC", limit: 200 }).catch(() => []),
    queryScoped("attachments", {
      allowNullProject: true,
      whereExtra: user.canSeeFinance ? void 0 : "is_financial = 0",
      orderBy: "created_at DESC",
      limit: 500,
      updatedCol: "updated_at"
    }),
    queryScoped("report_snapshots", { noSoftDelete: true, orderBy: "created_at DESC", limit: 60 }).catch(() => []),
    queryScoped("realx_imports", { noSoftDelete: true, orderBy: "at DESC", limit: 30 }).catch(() => []),
    db.prepare(
      `SELECT id, actor_id, action, entity_kind, entity_id, project_id, created_at
         FROM audit_logs ORDER BY created_at DESC LIMIT 120`
    ).all(),
    db.prepare(
      `SELECT c.*, cm.last_read_at FROM conversations c
         INNER JOIN conversation_members cm ON cm.conversation_id = c.id
         WHERE cm.user_id = ? AND c.deleted_at IS NULL
         ORDER BY c.updated_at DESC`
    ).bind(user.id).all(),
    db.prepare(
      `SELECT conversation_id, user_id FROM conversation_members
         WHERE conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = ?)`
    ).bind(user.id).all(),
    db.prepare(
      `SELECT m.* FROM messages m
         INNER JOIN conversation_members cm ON cm.conversation_id = m.conversation_id
         WHERE cm.user_id = ? AND m.deleted_at IS NULL
         ORDER BY m.created_at ASC LIMIT 500`
    ).bind(user.id).all(),
    db.prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`).bind(user.id).all()
  ]);
  const assignmentsByUser = /* @__PURE__ */ new Map();
  for (const a of userAssignmentsRes.results) {
    const cur = assignmentsByUser.get(a.user_id) || { projectIds: [], towerIds: [] };
    cur.projectIds.push(a.project_id);
    if (a.tower_ids_json) {
      try {
        cur.towerIds.push(...JSON.parse(a.tower_ids_json));
      } catch {
      }
    }
    assignmentsByUser.set(a.user_id, cur);
  }
  const sanitizedUsers = usersRes.results.map((u) => {
    const map = assignmentsByUser.get(String(u.id)) || { projectIds: [], towerIds: [] };
    const base = {
      id: u.id,
      company_id: u.company_id,
      org_id: u.org_id,
      name: u.name,
      initials: u.initials,
      title: u.title,
      role: u.role,
      department: u.department,
      responsibility: u.responsibility,
      units_label: u.units_label,
      avatar_key: u.avatar_key,
      avatar_url: u.avatar_url,
      is_active: u.is_active,
      projectIds: map.projectIds,
      towerIds: map.towerIds
    };
    if (!isAdmin && String(u.id) !== user.id) return base;
    return {
      ...base,
      phone_e164: u.phone_e164,
      email: u.email,
      is_demo_account: u.is_demo_account
    };
  });
  const sanitizedOrgs = isAdmin || user.canSeeFinance ? orgsRes.results : orgsRes.results.map((o) => ({
    id: o.id,
    company_id: o.company_id,
    type: o.type,
    name: o.name,
    discipline: o.discipline,
    contact_name: o.contact_name,
    is_active: o.is_active
  }));
  const scopedIssues = issues.map((i) => {
    if (user.canSeeFinance) return i;
    const copy = { ...i };
    delete copy.financial_impact;
    return copy;
  });
  const membersByConv = /* @__PURE__ */ new Map();
  for (const cm of conversationMembersRes.results) {
    const arr = membersByConv.get(cm.conversation_id) || [];
    arr.push(cm.user_id);
    membersByConv.set(cm.conversation_id, arr);
  }
  return c.json({
    me: user,
    company,
    organizations: sanitizedOrgs,
    users: sanitizedUsers,
    projects: scopedProjects,
    zones,
    workPackages,
    milestones,
    stageDefs,
    units,
    unitStages,
    inspections,
    tasks,
    issues: scopedIssues,
    rfis,
    ncrs,
    approvals: approvals.map((a) => stripApprovalFinancials(a, user.canSeeFinance)),
    dailyReports,
    siteUpdates,
    comments: commentsRes.results,
    boqItems: boqItems.map((b) => {
      if (user.canSeeFinance) return b;
      const copy = { ...b };
      delete copy.rate;
      return copy;
    }),
    materialStock,
    storeRequests,
    issueNotes,
    materialUses,
    materialReturns,
    materialPasses: passes,
    indents,
    materialRequests,
    purchaseOrders: purchaseOrders.map((po) => stripPurchaseOrderFinancials(po, user.canSeeFinance)),
    deliveries,
    goodsReceipts,
    reconciliations,
    invoices,
    weekPlans,
    headcounts,
    safetyInspections,
    attachments,
    reportSnapshots,
    realxImports,
    activityLogs: auditLogsRes.results.filter((a) => !a.project_id || canAccessProject(user, String(a.project_id))),
    conversations: conversationsRes.results.map((conv) => ({
      ...conv,
      memberIds: membersByConv.get(String(conv.id)) || []
    })),
    messages: messagesRes.results,
    notifications: notificationsRes.results,
    syncVersion: await getSyncVersion(c.env, user.companyId),
    deltaSince: since,
    syncedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
});

// src/routes/work.ts
var workRoutes = new Hono3();
workRoutes.use("*", requireAuth);
var priorityEnum = external_exports.enum(["critical", "high", "medium", "low"]);
var taskCreateSchema = external_exports.object({
  title: external_exports.string().min(2).max(200),
  description: external_exports.string().max(2e3).default(""),
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  unitId: external_exports.string().nullable().optional(),
  workPackageId: external_exports.string().nullable().optional(),
  assigneeId: external_exports.string().min(1),
  dueDate: external_exports.string().min(8),
  priority: priorityEnum.default("medium"),
  status: external_exports.enum(["todo", "in_progress", "blocked", "done"]).default("todo")
});
var taskUpdateSchema = taskCreateSchema.partial().extend({
  blockedReason: external_exports.string().max(400).nullable().optional()
});
var issueCreateSchema = external_exports.object({
  title: external_exports.string().min(2).max(200),
  category: external_exports.enum(["Safety", "Quality", "Contractor", "Design", "Material", "Money", "Delay"]),
  description: external_exports.string().max(2e3).default(""),
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  unitId: external_exports.string().nullable().optional(),
  workPackageId: external_exports.string().nullable().optional(),
  location: external_exports.string().max(160).default(""),
  priority: priorityEnum.default("medium"),
  ownerId: external_exports.string().min(1),
  dueDate: external_exports.string().min(8),
  status: external_exports.enum(["open", "in_progress", "blocked", "resolved"]).default("open"),
  isDelayIssue: external_exports.boolean().default(false),
  delayCause: external_exports.enum(["Material", "Labour", "Design", "Approval", "Equipment", "Weather", "Contractor"]).nullable().optional(),
  delayDays: external_exports.number().int().min(0).max(3650).default(0),
  linkedPassId: external_exports.string().nullable().optional(),
  financialImpact: external_exports.number().int().min(0).nullable().optional()
});
var issueUpdateSchema = issueCreateSchema.partial();
var ncrCreateSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  unitId: external_exports.string().nullable().optional(),
  stageId: external_exports.string().nullable().optional(),
  inspectionId: external_exports.string().nullable().optional(),
  linkedIssueId: external_exports.string().nullable().optional(),
  title: external_exports.string().min(2).max(200),
  description: external_exports.string().max(2e3).default(""),
  severity: external_exports.enum(["minor", "major", "critical"]).default("major"),
  location: external_exports.string().max(160).default(""),
  rootCause: external_exports.string().max(1e3).default(""),
  capaAction: external_exports.string().max(1e3).default(""),
  assignedToId: external_exports.string().min(1),
  fixBy: external_exports.string().min(8)
});
var ncrUpdateSchema = ncrCreateSchema.partial().extend({
  status: external_exports.enum(["open", "in_rework", "awaiting_qc", "closed", "void"]).optional(),
  reworkNote: external_exports.string().max(1e3).nullable().optional(),
  verificationNote: external_exports.string().max(1e3).nullable().optional(),
  voidReason: external_exports.string().max(400).nullable().optional()
});
workRoutes.get("/tasks", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM tasks WHERE project_id = ? AND deleted_at IS NULL ORDER BY due_date ASC`
  ).bind(projectId).all() : await c.env.DB.prepare(`SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY due_date ASC LIMIT 300`).all();
  return c.json({
    tasks: rows.results.filter((r) => canAccessProject(user, String(r.project_id)))
  });
});
workRoutes.post("/tasks", async (c) => {
  const actor = c.get("auth");
  const parsed = taskCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid task", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) {
    return c.json({ error: "No access to project", code: "FORBIDDEN" }, 403);
  }
  const id = `t-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("TASK");
  const completedAt = d.status === "done" ? (/* @__PURE__ */ new Date()).toISOString() : null;
  await c.env.DB.prepare(
    `INSERT INTO tasks (id, code, title, description, project_id, tower_id, unit_id, work_package_id, assignee_id, creator_id, due_date, priority, status, completed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.title.trim(),
    d.description.trim(),
    d.projectId,
    d.towerId ?? null,
    d.unitId ?? null,
    d.workPackageId ?? null,
    d.assigneeId,
    actor.id,
    d.dueDate,
    d.priority,
    d.status,
    completedAt
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "task.create",
    entityKind: "task",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, ...d, creatorId: actor.id }, 201);
});
workRoutes.patch("/tasks/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Task not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = taskUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid task update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  const completedAt = nextStatus === "done" ? existing.completed_at || (/* @__PURE__ */ new Date()).toISOString() : null;
  await c.env.DB.prepare(
    `UPDATE tasks
     SET title = ?, description = ?, tower_id = ?, unit_id = ?, work_package_id = ?,
         assignee_id = ?, due_date = ?, priority = ?, status = ?, blocked_reason = ?, completed_at = ?
     WHERE id = ?`
  ).bind(
    d.title?.trim() ?? existing.title,
    d.description?.trim() ?? existing.description,
    d.towerId !== void 0 ? d.towerId : existing.tower_id,
    d.unitId !== void 0 ? d.unitId : existing.unit_id,
    d.workPackageId !== void 0 ? d.workPackageId : existing.work_package_id,
    d.assigneeId ?? existing.assignee_id,
    d.dueDate ?? existing.due_date,
    d.priority ?? existing.priority,
    nextStatus,
    d.blockedReason !== void 0 ? d.blockedReason : existing.blocked_reason,
    completedAt,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "task.update",
    entityKind: "task",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
workRoutes.delete("/tasks/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Task not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.creator_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this task", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE tasks SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "task.delete",
    entityKind: "task",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
workRoutes.get("/issues", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const onlyDelays = c.req.query("delayOnly") === "true";
  const sql = projectId ? `SELECT * FROM issues WHERE project_id = ? AND deleted_at IS NULL ${onlyDelays ? "AND is_delay_issue = 1" : ""} ORDER BY created_at DESC` : `SELECT * FROM issues WHERE deleted_at IS NULL ${onlyDelays ? "AND is_delay_issue = 1" : ""} ORDER BY created_at DESC LIMIT 250`;
  const rows = projectId ? await c.env.DB.prepare(sql).bind(projectId).all() : await c.env.DB.prepare(sql).all();
  const scoped = rows.results.filter((r) => canAccessProject(user, String(r.project_id))).map((r) => {
    if (user.canSeeFinance) return r;
    const copy = { ...r };
    delete copy.financial_impact;
    return copy;
  });
  return c.json({ issues: scoped });
});
workRoutes.post("/issues", async (c) => {
  const actor = c.get("auth");
  const parsed = issueCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid issue", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `i-${crypto.randomUUID().slice(0, 8)}`;
  const isDelay = d.isDelayIssue || d.category === "Delay";
  const code = generateSafeCode(isDelay ? "DLY" : "PROB");
  await c.env.DB.prepare(
    `INSERT INTO issues (id, code, title, category, description, project_id, tower_id, unit_id, work_package_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days, linked_pass_id, financial_impact)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.title.trim(),
    d.category,
    d.description.trim(),
    d.projectId,
    d.towerId ?? null,
    d.unitId ?? null,
    d.workPackageId ?? null,
    d.location.trim(),
    d.priority,
    d.ownerId,
    actor.id,
    d.dueDate,
    d.status,
    isDelay ? 1 : 0,
    d.delayCause ?? null,
    d.delayDays,
    d.linkedPassId ?? null,
    actor.canSeeFinance ? d.financialImpact ?? null : null
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "issue.create",
    entityKind: "issue",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, ...d, isDelayIssue: isDelay }, 201);
});
workRoutes.patch("/issues/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM issues WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Issue not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = issueUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid issue update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  const resolvedAt = nextStatus === "resolved" ? existing.resolved_at || (/* @__PURE__ */ new Date()).toISOString() : null;
  await c.env.DB.prepare(
    `UPDATE issues
     SET title = ?, category = ?, description = ?, unit_id = ?, location = ?, priority = ?, owner_id = ?,
         due_date = ?, status = ?, is_delay_issue = ?, delay_cause = ?, delay_days = ?,
         linked_pass_id = ?, financial_impact = ?, resolved_at = ?
     WHERE id = ?`
  ).bind(
    d.title?.trim() ?? existing.title,
    d.category ?? existing.category,
    d.description?.trim() ?? existing.description,
    d.unitId !== void 0 ? d.unitId : existing.unit_id,
    d.location?.trim() ?? existing.location,
    d.priority ?? existing.priority,
    d.ownerId ?? existing.owner_id,
    d.dueDate ?? existing.due_date,
    nextStatus,
    d.isDelayIssue !== void 0 ? d.isDelayIssue ? 1 : 0 : existing.is_delay_issue,
    d.delayCause !== void 0 ? d.delayCause : existing.delay_cause,
    d.delayDays !== void 0 ? d.delayDays : existing.delay_days,
    d.linkedPassId !== void 0 ? d.linkedPassId : existing.linked_pass_id,
    actor.canSeeFinance && d.financialImpact !== void 0 ? d.financialImpact : existing.financial_impact,
    resolvedAt,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "issue.update",
    entityKind: "issue",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
workRoutes.delete("/issues/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM issues WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Issue not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.creator_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this issue", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE issues SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "issue.delete",
    entityKind: "issue",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
workRoutes.get("/ncrs", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`
  ).bind(projectId).all() : await c.env.DB.prepare(`SELECT * FROM ncrs WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`).all();
  return c.json({
    ncrs: rows.results.filter((r) => canAccessProject(user, String(r.project_id)))
  });
});
workRoutes.post("/ncrs", async (c) => {
  const actor = c.get("auth");
  const parsed = ncrCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid NCR", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `ncr-${crypto.randomUUID().slice(0, 8)}`;
  const ncrCode = generateSafeCode("NCR");
  await c.env.DB.prepare(
    `INSERT INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, linked_issue_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, fix_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?, ?, ?)`
  ).bind(
    id,
    ncrCode,
    d.projectId,
    d.unitId ?? null,
    d.stageId ?? null,
    d.inspectionId ?? null,
    d.linkedIssueId ?? null,
    d.title.trim(),
    d.description.trim(),
    d.severity,
    d.location.trim(),
    d.rootCause.trim(),
    d.capaAction.trim(),
    actor.id,
    d.assignedToId,
    d.fixBy
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "ncr.create",
    entityKind: "ncr",
    entityId: id,
    projectId: d.projectId,
    after: { ncrCode, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, ncrCode, status: "open", reworkRound: 1, ...d }, 201);
});
workRoutes.patch("/ncrs/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM ncrs WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "NCR not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = ncrUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid NCR update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  if (nextStatus === "closed" && existing.status !== "closed" && !canVerifyQC(actor.role)) {
    return c.json({ error: "Only QC, Survey, PM, or Executive can verify and close an NCR.", code: "FORBIDDEN" }, 403);
  }
  let nextRound = Number(existing.rework_round || 1);
  if (nextStatus === "in_rework" && existing.status === "awaiting_qc") {
    nextRound += 1;
  }
  const verifiedBy = nextStatus === "closed" ? existing.verified_by_id || actor.id : existing.verified_by_id;
  const closedAt = nextStatus === "closed" ? existing.closed_at || (/* @__PURE__ */ new Date()).toISOString() : null;
  await c.env.DB.prepare(
    `UPDATE ncrs
     SET title = ?, description = ?, severity = ?, location = ?, root_cause = ?, capa_action = ?,
         assigned_to_id = ?, fix_by = ?, status = ?, rework_round = ?, rework_note = ?,
         verification_note = ?, void_reason = ?, verified_by_id = ?, closed_at = ?
     WHERE id = ?`
  ).bind(
    d.title?.trim() ?? existing.title,
    d.description?.trim() ?? existing.description,
    d.severity ?? existing.severity,
    d.location?.trim() ?? existing.location,
    d.rootCause?.trim() ?? existing.root_cause,
    d.capaAction?.trim() ?? existing.capa_action,
    d.assignedToId ?? existing.assigned_to_id,
    d.fixBy ?? existing.fix_by,
    nextStatus,
    nextRound,
    d.reworkNote !== void 0 ? d.reworkNote : existing.rework_note,
    d.verificationNote !== void 0 ? d.verificationNote : existing.verification_note,
    d.voidReason !== void 0 ? d.voidReason : existing.void_reason,
    verifiedBy,
    closedAt,
    id
  ).run();
  if (existing.inspection_id && existing.observation_id) {
    const ins = await c.env.DB.prepare(`SELECT observations_json FROM inspections WHERE id = ?`).bind(String(existing.inspection_id)).first();
    if (ins) {
      try {
        const obsList = JSON.parse(ins.observations_json);
        const nextObsStatus = nextStatus === "closed" ? "closed" : nextStatus === "awaiting_qc" ? "fixed" : "open";
        const updated = obsList.map(
          (o) => o.id === existing.observation_id ? {
            ...o,
            status: nextObsStatus,
            fixedNote: d.reworkNote ?? o.fixedNote,
            closedAt: nextStatus === "closed" ? closedAt : void 0
          } : o
        );
        await c.env.DB.prepare(`UPDATE inspections SET observations_json = ? WHERE id = ?`).bind(JSON.stringify(updated), String(existing.inspection_id)).run();
      } catch {
      }
    }
  }
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "ncr.update",
    entityKind: "ncr",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, reworkRound: nextRound },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: nextStatus, reworkRound: nextRound });
});
workRoutes.delete("/ncrs/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM ncrs WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "NCR not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this NCR", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE ncrs SET status = 'void', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "ncr.delete",
    entityKind: "ncr",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});

// src/routes/passes.ts
var passesRoutes = new Hono3();
passesRoutes.use("*", requireAuth);
var passItemSchema = external_exports.object({
  itemId: external_exports.string().optional(),
  name: external_exports.string().min(1).max(160),
  spec: external_exports.string().max(160).optional(),
  qty: external_exports.number().positive(),
  unit: external_exports.string().min(1).max(32),
  issuedQty: external_exports.number().min(0).optional()
});
var createPassSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  unitId: external_exports.string().nullable().optional(),
  zoneId: external_exports.string().nullable().optional(),
  passType: external_exports.enum(["need_pass", "material_issue", "gate_out", "gate_in", "transfer", "return"]),
  title: external_exports.string().min(2).max(200),
  description: external_exports.string().max(2e3).default(""),
  urgency: external_exports.enum(["normal", "urgent", "critical"]).default("normal"),
  linkedDelayIssueId: external_exports.string().nullable().optional(),
  linkedStoreRequestId: external_exports.string().nullable().optional(),
  items: external_exports.array(passItemSchema).min(1),
  neededBy: external_exports.string().min(8),
  takenByName: external_exports.string().max(120).default(""),
  takenByPhone: external_exports.string().max(24).nullable().optional(),
  vehicleNumber: external_exports.string().max(32).nullable().optional(),
  securityGateNote: external_exports.string().max(500).nullable().optional()
});
var updatePassSchema = createPassSchema.partial().extend({
  status: external_exports.enum(["draft", "pending_approval", "approved", "issued", "gate_verified", "completed", "void"]).optional(),
  voidReason: external_exports.string().max(400).nullable().optional()
});
passesRoutes.get("/", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM material_passes WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM material_passes WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`
  ).all();
  return c.json({
    passes: rows.results.filter((r) => canAccessProject(user, String(r.project_id))).map((r) => ({
      ...r,
      items: safeParseJson(r.items_json, [])
    }))
  });
});
passesRoutes.post("/", async (c) => {
  const actor = c.get("auth");
  const parsed = createPassSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid material pass", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `pass-${crypto.randomUUID().slice(0, 8)}`;
  const prefix = d.passType === "need_pass" ? "NEED" : d.passType.startsWith("gate") ? "GATE" : "PASS";
  const passCode = generateSafeCode(prefix);
  const boqIds = d.items.map((it) => it.itemId).filter(Boolean);
  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO material_passes (
        id, pass_code, project_id, unit_id, zone_id, pass_type, title, description, urgency, status,
        linked_delay_issue_id, linked_store_request_id, items_json, boq_item_ids_json, requested_by_id, needed_by,
        taken_by_name, taken_by_phone, vehicle_number, security_gate_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      passCode,
      d.projectId,
      d.unitId ?? null,
      d.zoneId ?? null,
      d.passType,
      d.title.trim(),
      d.description.trim(),
      d.urgency,
      d.linkedDelayIssueId ?? null,
      d.linkedStoreRequestId ?? null,
      JSON.stringify(d.items),
      boqIds.length ? JSON.stringify(boqIds) : null,
      actor.id,
      d.neededBy,
      d.takenByName.trim(),
      d.takenByPhone ?? null,
      d.vehicleNumber ?? null,
      d.securityGateNote ?? null
    )
  ];
  if (d.linkedDelayIssueId) {
    stmts.push(
      c.env.DB.prepare(`UPDATE issues SET linked_pass_id = ? WHERE id = ?`).bind(id, d.linkedDelayIssueId)
    );
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "pass.create",
    entityKind: "material_pass",
    entityId: id,
    projectId: d.projectId,
    after: { passCode, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, passCode, status: "pending_approval", ...d }, 201);
});
passesRoutes.patch("/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM material_passes WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Material pass not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updatePassSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid update", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  const lockedStates = /* @__PURE__ */ new Set(["issued", "gate_verified", "completed"]);
  if (lockedStates.has(String(existing.status)) && !canApprovePasses(actor.role)) {
    return c.json({ error: "Only Stores, PM, Purchase, or Executive can modify an issued pass.", code: "FORBIDDEN" }, 403);
  }
  if ((nextStatus === "approved" || nextStatus === "issued" || nextStatus === "gate_verified") && nextStatus !== existing.status && !canApprovePasses(actor.role)) {
    return c.json({ error: "Only Stores, PM, Purchase, or Executive can approve/issue passes.", code: "FORBIDDEN" }, 403);
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const approvedBy = nextStatus === "approved" && !existing.approved_by_id ? actor.id : existing.approved_by_id;
  const issuedBy = nextStatus === "issued" && !existing.issued_by_id ? actor.id : existing.issued_by_id;
  const issuedAt = nextStatus === "issued" && !existing.issued_at ? now : existing.issued_at;
  const gateVerifiedAt = nextStatus === "gate_verified" && !existing.gate_verified_at ? now : existing.gate_verified_at;
  const effectiveItems = d.items ?? safeParseJson(existing.items_json, []);
  const boqIds = effectiveItems.map((it) => it.itemId).filter(Boolean);
  const stmts = [
    c.env.DB.prepare(
      `UPDATE material_passes
       SET pass_type = ?, title = ?, description = ?, urgency = ?, status = ?, unit_id = ?, zone_id = ?,
           linked_delay_issue_id = ?, items_json = ?, boq_item_ids_json = ?, needed_by = ?, taken_by_name = ?,
           taken_by_phone = ?, vehicle_number = ?, security_gate_note = ?, void_reason = ?, approved_by_id = ?,
           issued_by_id = ?, issued_at = ?, gate_verified_at = ?
       WHERE id = ?`
    ).bind(
      d.passType ?? existing.pass_type,
      d.title?.trim() ?? existing.title,
      d.description?.trim() ?? existing.description,
      d.urgency ?? existing.urgency,
      nextStatus,
      d.unitId !== void 0 ? d.unitId : existing.unit_id,
      d.zoneId !== void 0 ? d.zoneId : existing.zone_id,
      d.linkedDelayIssueId !== void 0 ? d.linkedDelayIssueId : existing.linked_delay_issue_id,
      d.items ? JSON.stringify(d.items) : existing.items_json,
      boqIds.length ? JSON.stringify(boqIds) : existing.boq_item_ids_json,
      d.neededBy ?? existing.needed_by,
      d.takenByName !== void 0 ? d.takenByName.trim() : existing.taken_by_name,
      d.takenByPhone !== void 0 ? d.takenByPhone : existing.taken_by_phone,
      d.vehicleNumber !== void 0 ? d.vehicleNumber : existing.vehicle_number,
      d.securityGateNote !== void 0 ? d.securityGateNote : existing.security_gate_note,
      d.voidReason !== void 0 ? d.voidReason : existing.void_reason,
      approvedBy,
      issuedBy,
      issuedAt,
      gateVerifiedAt,
      id
    )
  ];
  const linkedDelayId = d.linkedDelayIssueId ?? existing.linked_delay_issue_id;
  const linkedUnitId = d.unitId ?? existing.unit_id;
  if (nextStatus === "issued" || nextStatus === "completed") {
    if (linkedDelayId) {
      stmts.push(
        c.env.DB.prepare(
          `UPDATE issues SET status = 'resolved', resolved_at = COALESCE(resolved_at, ?) WHERE id = ? AND status != 'resolved'`
        ).bind(now, linkedDelayId)
      );
    }
    if (linkedUnitId) {
      stmts.push(
        c.env.DB.prepare(
          `UPDATE unit_stages SET status = 'in_progress', waiting_for = NULL, updated_at = ?
           WHERE unit_id = ? AND status = 'waiting'`
        ).bind(now, linkedUnitId)
      );
    }
    if (existing.status !== "issued" && existing.status !== "completed") {
      for (const item of effectiveItems) {
        if (item.itemId) {
          stmts.push(
            c.env.DB.prepare(
              `INSERT OR IGNORE INTO issue_notes (id, code, project_id, pass_id, item_id, qty, unit_id, engineer_id, issued_by_id, taken_by, at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              `min-${crypto.randomUUID().slice(0, 8)}`,
              generateSafeCode("MIN"),
              String(existing.project_id),
              id,
              item.itemId,
              item.qty,
              linkedUnitId,
              String(existing.requested_by_id),
              actor.id,
              String(d.takenByName ?? existing.taken_by_name ?? actor.name),
              now
            )
          );
        }
      }
    }
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: nextStatus === "void" ? "pass.void" : "pass.update",
    entityKind: "material_pass",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, status: nextStatus },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: nextStatus });
});
passesRoutes.delete("/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM material_passes WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Material pass not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  if (!canDeleteRecord(actor, String(existing.requested_by_id), String(existing.project_id)) && !canApprovePasses(actor.role)) {
    return c.json({ error: "Not allowed to delete this material pass", code: "FORBIDDEN" }, 403);
  }
  const body = await c.req.json().catch(() => ({}));
  await c.env.DB.prepare(
    `UPDATE material_passes
     SET status = 'void', void_reason = ?, deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?`
  ).bind(body.voidReason || "Deleted by user", id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "pass.delete",
    entityKind: "material_pass",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { voidReason: body.voidReason || "Deleted by user" },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
function safeParseJson(raw2, fallback) {
  if (typeof raw2 !== "string") return fallback;
  try {
    return JSON.parse(raw2);
  } catch {
    return fallback;
  }
}
__name(safeParseJson, "safeParseJson");

// src/routes/invoices.ts
var invoicesRoutes = new Hono3();
invoicesRoutes.use("*", requireAuth);
var invoiceLineSchema = external_exports.object({
  description: external_exports.string().min(1).max(200),
  qty: external_exports.number().positive(),
  unit: external_exports.string().min(1).max(32),
  rateInr: external_exports.number().min(0),
  amountInr: external_exports.number().min(0)
});
var createInvoiceSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  orgId: external_exports.string().min(1),
  poId: external_exports.string().nullable().optional(),
  reconciliationId: external_exports.string().nullable().optional(),
  invoiceType: external_exports.enum(["ra_bill", "vendor_invoice", "advance", "retention_release"]).default("ra_bill"),
  invoiceNumber: external_exports.string().min(2).max(80),
  title: external_exports.string().min(2).max(200),
  description: external_exports.string().max(2e3).default(""),
  invoiceDate: external_exports.string().min(8),
  dueDate: external_exports.string().min(8),
  lineItems: external_exports.array(invoiceLineSchema).min(1),
  gstInr: external_exports.number().int().min(0).default(0),
  retentionInr: external_exports.number().int().min(0).default(0),
  recoveryDeductionInr: external_exports.number().int().min(0).default(0),
  status: external_exports.enum([
    "draft",
    "submitted",
    "pm_verified",
    "commercial_checked",
    "approved",
    "rework_requested",
    "rejected",
    "paid",
    "void"
  ]).default("submitted")
});
var updateInvoiceSchema = createInvoiceSchema.partial().extend({
  decisionNote: external_exports.string().max(500).nullable().optional()
});
invoicesRoutes.get("/", async (c) => {
  const user = c.get("auth");
  if (!user.canSeeFinance) {
    return c.json({ error: "Financial records are restricted for your role.", code: "FINANCE_FORBIDDEN" }, 403);
  }
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM invoices WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM invoices WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`
  ).all();
  return c.json({
    invoices: rows.results.filter((r) => canAccessProject(user, String(r.project_id))).map((r) => ({
      ...r,
      lineItems: typeof r.line_items_json === "string" ? JSON.parse(r.line_items_json) : []
    }))
  });
});
invoicesRoutes.post("/", async (c) => {
  const actor = c.get("auth");
  if (!actor.canSeeFinance) {
    return c.json({ error: "Financial access required.", code: "FINANCE_FORBIDDEN" }, 403);
  }
  const parsed = createInvoiceSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid invoice", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const subtotalInr = Math.round(d.lineItems.reduce((sum, l) => sum + l.amountInr, 0));
  const netPayableInr = Math.max(0, subtotalInr + d.gstInr - d.retentionInr - d.recoveryDeductionInr);
  const id = `inv-${crypto.randomUUID().slice(0, 8)}`;
  const invoiceCode = generateSafeCode("INV");
  await c.env.DB.prepare(
    `INSERT INTO invoices (
      id, invoice_code, project_id, org_id, po_id, reconciliation_id, invoice_type, invoice_number,
      title, description, invoice_date, due_date, line_items_json, subtotal_inr, gst_inr,
      retention_inr, recovery_deduction_inr, net_payable_inr, status, submitted_by_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    invoiceCode,
    d.projectId,
    d.orgId,
    d.poId ?? null,
    d.reconciliationId ?? null,
    d.invoiceType,
    d.invoiceNumber.trim(),
    d.title.trim(),
    d.description.trim(),
    d.invoiceDate,
    d.dueDate,
    JSON.stringify(d.lineItems),
    subtotalInr,
    d.gstInr,
    d.retentionInr,
    d.recoveryDeductionInr,
    netPayableInr,
    d.status,
    actor.id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "invoice.create",
    entityKind: "invoice",
    entityId: id,
    projectId: d.projectId,
    after: { invoiceCode, subtotalInr, netPayableInr, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, invoiceCode, subtotalInr, netPayableInr, ...d }, 201);
});
invoicesRoutes.patch("/:id", async (c) => {
  const actor = c.get("auth");
  if (!actor.canSeeFinance) {
    return c.json({ error: "Financial access required.", code: "FINANCE_FORBIDDEN" }, 403);
  }
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Invoice not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateInvoiceSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid invoice update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  if ((nextStatus === "approved" || nextStatus === "paid" || nextStatus === "rejected") && nextStatus !== existing.status && !canApproveInvoices(actor.role)) {
    return c.json({ error: "Only Executive, PM, or Commercial can approve/pay invoices.", code: "FORBIDDEN" }, 403);
  }
  const lineItems = d.lineItems ?? JSON.parse(String(existing.line_items_json || "[]"));
  const subtotalInr = Math.round(lineItems.reduce((sum, l) => sum + l.amountInr, 0));
  const gstInr = d.gstInr ?? Number(existing.gst_inr || 0);
  const retentionInr = d.retentionInr ?? Number(existing.retention_inr || 0);
  const recoveryInr = d.recoveryDeductionInr ?? Number(existing.recovery_deduction_inr || 0);
  const netPayableInr = Math.max(0, subtotalInr + gstInr - retentionInr - recoveryInr);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const verifiedBy = nextStatus === "pm_verified" || nextStatus === "commercial_checked" ? actor.id : existing.verified_by_id;
  const approvedBy = nextStatus === "approved" ? existing.approved_by_id || actor.id : existing.approved_by_id;
  const paidAt = nextStatus === "paid" ? existing.paid_at || now : existing.paid_at;
  await c.env.DB.prepare(
    `UPDATE invoices
     SET org_id = ?, po_id = ?, reconciliation_id = ?, invoice_type = ?, invoice_number = ?, title = ?, description = ?,
         invoice_date = ?, due_date = ?, line_items_json = ?, subtotal_inr = ?, gst_inr = ?, retention_inr = ?,
         recovery_deduction_inr = ?, net_payable_inr = ?, status = ?, verified_by_id = ?, approved_by_id = ?,
         decision_note = ?, paid_at = ?
     WHERE id = ?`
  ).bind(
    d.orgId ?? existing.org_id,
    d.poId !== void 0 ? d.poId : existing.po_id,
    d.reconciliationId !== void 0 ? d.reconciliationId : existing.reconciliation_id,
    d.invoiceType ?? existing.invoice_type,
    d.invoiceNumber?.trim() ?? existing.invoice_number,
    d.title?.trim() ?? existing.title,
    d.description?.trim() ?? existing.description,
    d.invoiceDate ?? existing.invoice_date,
    d.dueDate ?? existing.due_date,
    JSON.stringify(lineItems),
    subtotalInr,
    gstInr,
    retentionInr,
    recoveryInr,
    netPayableInr,
    nextStatus,
    verifiedBy,
    approvedBy,
    d.decisionNote !== void 0 ? d.decisionNote : existing.decision_note,
    paidAt,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "invoice.update",
    entityKind: "invoice",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { ...d, subtotalInr, netPayableInr, status: nextStatus },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: nextStatus, netPayableInr });
});
invoicesRoutes.delete("/:id", async (c) => {
  const actor = c.get("auth");
  if (!actor.canSeeFinance) return c.json({ error: "Financial access required." }, 403);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Invoice not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.submitted_by_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this invoice", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE invoices SET status = 'void', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "invoice.delete",
    entityKind: "invoice",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});

// src/routes/media.ts
var mediaRoutes = new Hono3();
var ALLOWED_MIME_PREFIXES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/pdf",
  "text/csv",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.",
  "application/msword",
  "application/acad",
  "image/vnd.dwg"
];
var ALLOWED_ENTITY_KINDS = /* @__PURE__ */ new Set([
  "project",
  "unit",
  "task",
  "issue",
  "rfi",
  "ncr",
  "inspection",
  "approval",
  "dpr",
  "site_update",
  "material_pass",
  "material_request",
  "store_request",
  "work_package",
  "purchase_order",
  "invoice",
  "delivery",
  "grn",
  "message",
  "document",
  "stock",
  "brand",
  "avatar"
]);
var MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
var MAX_D1_BLOB_BYTES = 14e5;
function inferMediaType(mime) {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "document";
}
__name(inferMediaType, "inferMediaType");
function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
__name(bytesToBase64, "bytesToBase64");
function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
__name(base64ToBytes, "base64ToBytes");
async function readStoredBlob(env, r2Key, rangeHeader, rawHeaders) {
  if (env.MEDIA) {
    const obj = rangeHeader && rawHeaders ? await env.MEDIA.get(r2Key, { range: rawHeaders }) : await env.MEDIA.get(r2Key);
    if (obj) {
      const h = new Headers();
      obj.writeHttpMetadata(h);
      let range;
      if (rangeHeader && obj.range && "offset" in obj.range && "length" in obj.range && typeof obj.range.offset === "number" && typeof obj.range.length === "number") {
        range = { offset: obj.range.offset, length: obj.range.length };
      }
      return {
        body: obj.body,
        size: obj.size,
        contentType: h.get("Content-Type") || "application/octet-stream",
        etag: obj.httpEtag,
        range
      };
    }
  }
  const row = await env.DB.prepare(
    `SELECT content_type, size_bytes, data_base64, etag FROM media_blobs WHERE r2_key = ?`
  ).bind(r2Key).first();
  if (!row) return null;
  const full = base64ToBytes(row.data_base64);
  if (rangeHeader) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), full.length - 1) : full.length - 1;
      const slice = full.subarray(start, end + 1);
      return {
        body: slice,
        size: full.length,
        contentType: row.content_type,
        etag: row.etag,
        range: { offset: start, length: slice.length }
      };
    }
  }
  return {
    body: full,
    size: full.length,
    contentType: row.content_type,
    etag: row.etag
  };
}
__name(readStoredBlob, "readStoredBlob");
mediaRoutes.get("/public/*", async (c) => {
  const key = c.req.path.replace(/^\/v1\/media\/public\//, "");
  if (!key || key.includes("..")) {
    return c.json({ error: "Invalid key" }, 400);
  }
  const cfCache = typeof caches !== "undefined" && "default" in caches ? caches.default : null;
  const cacheReq = new Request(c.req.url, { method: "GET" });
  if (cfCache) {
    const hit = await cfCache.match(cacheReq);
    if (hit) return hit;
  }
  const stored = await readStoredBlob(c.env, `public/${key}`);
  if (!stored) {
    return c.json({ error: "Asset not found" }, 404);
  }
  const headers = new Headers();
  headers.set("Content-Type", stored.contentType);
  headers.set("etag", stored.etag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "sandbox");
  const response = new Response(stored.body, { headers });
  if (cfCache) {
    c.executionCtx?.waitUntil(cfCache.put(cacheReq, response.clone()));
  }
  return response;
});
mediaRoutes.use("*", requireAuth);
mediaRoutes.get("/", async (c) => {
  const user = c.get("auth");
  const entityKind = c.req.query("entityKind");
  const entityId = c.req.query("entityId");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  let rows = [];
  if (entityKind && entityId) {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE entity_kind = ? AND entity_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`
    ).bind(entityKind, entityId).all();
    rows = res.results;
  } else if (projectId) {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`
    ).bind(projectId).all();
    rows = res.results;
  } else {
    const res = await c.env.DB.prepare(
      `SELECT * FROM attachments WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`
    ).all();
    rows = res.results;
  }
  const filtered = rows.filter((r) => {
    if (r.is_financial === 1 && !user.canSeeFinance) return false;
    if (r.project_id && !canAccessProject(user, String(r.project_id))) return false;
    return true;
  });
  return c.json({ attachments: filtered });
});
mediaRoutes.post("/upload", async (c) => {
  const actor = c.get("auth");
  const form = await c.req.formData().catch(() => null);
  if (!form) {
    return c.json({ error: "Multipart form-data required.", code: "INVALID_FORM" }, 400);
  }
  const rawFile = form.get("file");
  if (!rawFile || typeof rawFile === "string") {
    return c.json({ error: "Missing file field.", code: "MISSING_FILE" }, 400);
  }
  const file = rawFile;
  const entityKind = String(form.get("entityKind") || "document");
  if (!ALLOWED_ENTITY_KINDS.has(entityKind)) {
    return c.json({ error: `Invalid entityKind: ${entityKind}`, code: "VALIDATION_ERROR" }, 400);
  }
  const entityId = String(form.get("entityId") || "general");
  const projectId = form.get("projectId") ? String(form.get("projectId")) : null;
  const title = String(form.get("title") || file.name || "Attachment").trim();
  const description = String(form.get("description") || "").trim();
  const category = String(form.get("category") || "Photo").trim();
  const revision = form.get("revision") ? String(form.get("revision")).trim() : null;
  const isFinancial = form.get("isFinancial") === "true" ? 1 : 0;
  if (projectId && !canAccessProject(actor, projectId)) {
    return c.json({ error: "No access to project", code: "FORBIDDEN" }, 403);
  }
  if (isFinancial === 1 && !actor.canSeeFinance) {
    return c.json({ error: "Financial access required", code: "FINANCE_FORBIDDEN" }, 403);
  }
  const mime = (file.type || "application/octet-stream").toLowerCase();
  if (!ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
    return c.json({ error: `Unsupported file type: ${mime}`, code: "UNSUPPORTED_MIME" }, 415);
  }
  const maxAllowed = c.env.MEDIA ? MAX_UPLOAD_BYTES : MAX_D1_BLOB_BYTES;
  if (file.size > maxAllowed) {
    return c.json(
      {
        error: c.env.MEDIA ? "File exceeds maximum 50 MB limit." : "File exceeds 1.4 MB D1 fallback limit; enable Cloudflare R2 bucket to upload up to 50 MB.",
        code: "FILE_TOO_LARGE"
      },
      413
    );
  }
  const id = `att-${crypto.randomUUID().slice(0, 10)}`;
  const safeName = (file.name || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
  const r2Key = `uploads/${projectId || "global"}/${entityKind}/${entityId}/${id}-${safeName}`;
  const mediaType = inferMediaType(mime);
  if (c.env.MEDIA) {
    await c.env.MEDIA.put(r2Key, file.stream(), {
      httpMetadata: { contentType: mime },
      customMetadata: {
        attachmentId: id,
        entityKind,
        entityId,
        uploadedBy: actor.id
      }
    });
  } else {
    const buf = new Uint8Array(await file.arrayBuffer());
    await c.env.DB.prepare(
      `INSERT OR REPLACE INTO media_blobs (r2_key, content_type, size_bytes, data_base64, etag)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(r2Key, mime, buf.byteLength, bytesToBase64(buf), `"${id}-${buf.byteLength}"`).run();
  }
  await c.env.DB.prepare(
    `INSERT INTO attachments (
      id, project_id, entity_kind, entity_id, media_type, category, title, description,
      file_name, r2_key, mime_type, size_bytes, revision, is_public, is_financial, uploaded_by_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).bind(
    id,
    projectId,
    entityKind,
    entityId,
    mediaType,
    category,
    title,
    description,
    safeName,
    r2Key,
    mime,
    file.size,
    revision,
    isFinancial,
    actor.id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "media.upload",
    entityKind: "attachment",
    entityId: id,
    projectId,
    after: { r2Key, title, mediaType, sizeBytes: file.size, backend: c.env.MEDIA ? "r2" : "d1_blobs" },
    ipHash: c.get("ipHash")
  });
  return c.json(
    {
      id,
      projectId,
      entityKind,
      entityId,
      mediaType,
      category,
      title,
      description,
      fileName: safeName,
      r2Key,
      mimeType: mime,
      sizeBytes: file.size,
      revision,
      url: `/v1/media/${id}/content`
    },
    201
  );
});
mediaRoutes.get("/:id/content", async (c) => {
  const user = c.get("auth");
  const id = c.req.param("id");
  const meta = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!meta) return c.json({ error: "Attachment not found" }, 404);
  if (meta.is_financial === 1 && !user.canSeeFinance) {
    return c.json({ error: "Financial attachment restricted" }, 403);
  }
  if (meta.project_id && !canAccessProject(user, String(meta.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const r2Key = String(meta.r2_key);
  const rangeHeader = c.req.header("Range");
  const stored = await readStoredBlob(c.env, r2Key, rangeHeader, c.req.raw.headers);
  if (!stored) return c.json({ error: "Stored object missing in storage" }, 404);
  const headers = new Headers();
  headers.set("Content-Type", stored.contentType);
  headers.set("etag", stored.etag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Content-Security-Policy", "sandbox");
  headers.set("Cache-Control", meta.is_public === 1 ? "public, max-age=86400" : "private, max-age=300");
  if (c.req.query("download") === "1") {
    headers.set("Content-Disposition", `attachment; filename="${String(meta.file_name || "attachment")}"`);
  }
  if (rangeHeader && stored.range) {
    const start = stored.range.offset;
    const end = start + stored.range.length - 1;
    headers.set("Content-Range", `bytes ${start}-${end}/${stored.size}`);
    headers.set("Content-Length", String(stored.range.length));
    return new Response(stored.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(stored.size));
  return new Response(stored.body, { status: 200, headers });
});
var updateMetaSchema = external_exports.object({
  title: external_exports.string().min(1).max(200).optional(),
  description: external_exports.string().max(2e3).optional(),
  category: external_exports.string().max(80).optional(),
  revision: external_exports.string().max(40).nullable().optional(),
  markupJson: external_exports.string().max(5e4).nullable().optional()
});
mediaRoutes.patch("/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Attachment not found" }, 404);
  if (existing.is_financial === 1 && !actor.canSeeFinance) {
    return c.json({ error: "Financial attachment restricted" }, 403);
  }
  if (existing.project_id && !canAccessProject(actor, String(existing.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const uploaderId = existing.uploaded_by_id ? String(existing.uploaded_by_id) : null;
  if (uploaderId && uploaderId !== actor.id && !canManageUsers(actor.role)) {
    return c.json({ error: "Only the uploader or a manager can edit this attachment" }, 403);
  }
  const parsed = updateMetaSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid metadata" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE attachments
     SET title = ?, description = ?, category = ?, revision = ?, markup_json = ?
     WHERE id = ?`
  ).bind(
    d.title?.trim() ?? existing.title,
    d.description?.trim() ?? existing.description,
    d.category?.trim() ?? existing.category,
    d.revision !== void 0 ? d.revision : existing.revision,
    d.markupJson !== void 0 ? d.markupJson : existing.markup_json,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "media.update",
    entityKind: "attachment",
    entityId: id,
    projectId: existing.project_id ? String(existing.project_id) : null,
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
mediaRoutes.delete("/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM attachments WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Attachment not found" }, 404);
  if (existing.is_financial === 1 && !actor.canSeeFinance) {
    return c.json({ error: "Financial attachment restricted" }, 403);
  }
  if (!canDeleteRecord(
    actor,
    existing.uploaded_by_id ? String(existing.uploaded_by_id) : null,
    existing.project_id ? String(existing.project_id) : null
  )) {
    return c.json({ error: "Not allowed to delete this attachment" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE attachments SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  const r2Key = String(existing.r2_key || "");
  if (existing.is_public !== 1 && r2Key.startsWith("uploads/")) {
    if (c.env.MEDIA && typeof c.env.MEDIA.delete === "function") {
      await c.env.MEDIA.delete(r2Key).catch(() => {
      });
    }
    await c.env.DB.prepare(`DELETE FROM media_blobs WHERE r2_key = ?`).bind(r2Key).run().catch(() => {
    });
  }
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "media.delete",
    entityKind: "attachment",
    entityId: id,
    projectId: existing.project_id ? String(existing.project_id) : null,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});

// src/routes/chat.ts
var chatRoutes = new Hono3();
chatRoutes.use("*", requireAuth);
var createConversationSchema = external_exports.object({
  kind: external_exports.enum(["channel", "dm"]),
  name: external_exports.string().min(1).max(120),
  topic: external_exports.string().max(400).optional(),
  projectId: external_exports.string().nullable().optional(),
  groupLabel: external_exports.enum(["Company", "Projects", "Site"]).nullable().optional(),
  memberIds: external_exports.array(external_exports.string()).min(1).max(100)
});
var sendMessageSchema = external_exports.object({
  body: external_exports.string().min(1).max(4e3),
  replyToId: external_exports.string().nullable().optional(),
  attachments: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  mentions: external_exports.array(external_exports.string()).default([]),
  links: external_exports.array(external_exports.object({ kind: external_exports.string(), id: external_exports.string() })).default([])
});
var editMessageSchema = external_exports.object({
  body: external_exports.string().min(1).max(4e3)
});
chatRoutes.get("/conversations", async (c) => {
  const user = c.get("auth");
  const [convsRes, membersRes, lastMsgsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT c.*, cm.last_read_at FROM conversations c
       INNER JOIN conversation_members cm ON cm.conversation_id = c.id
       WHERE cm.user_id = ? AND c.deleted_at IS NULL
       ORDER BY c.updated_at DESC`
    ).bind(user.id).all(),
    c.env.DB.prepare(
      `SELECT conversation_id, user_id FROM conversation_members
       WHERE conversation_id IN (
         SELECT conversation_id FROM conversation_members WHERE user_id = ?
       )`
    ).bind(user.id).all(),
    c.env.DB.prepare(
      `SELECT m.* FROM messages m
       INNER JOIN (
         SELECT conversation_id, MAX(created_at) AS max_at
         FROM messages
         WHERE deleted_at IS NULL
           AND conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = ?)
         GROUP BY conversation_id
       ) latest ON latest.conversation_id = m.conversation_id AND latest.max_at = m.created_at
       WHERE m.deleted_at IS NULL`
    ).bind(user.id).all()
  ]);
  const membersByConv = /* @__PURE__ */ new Map();
  for (const row of membersRes.results) {
    const arr = membersByConv.get(row.conversation_id) || [];
    arr.push(row.user_id);
    membersByConv.set(row.conversation_id, arr);
  }
  const lastByConv = /* @__PURE__ */ new Map();
  for (const m of lastMsgsRes.results) {
    lastByConv.set(String(m.conversation_id), m);
  }
  const conversations = convsRes.results.map((conv) => {
    const id = String(conv.id);
    return {
      ...conv,
      memberIds: membersByConv.get(id) || [],
      lastMessage: lastByConv.get(id) || null
    };
  });
  return c.json({ conversations });
});
chatRoutes.post("/conversations", async (c) => {
  const user = c.get("auth");
  const parsed = createConversationSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid conversation payload", details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  if (d.projectId && !canAccessProject(user, d.projectId)) {
    return c.json({ error: "No access to project" }, 403);
  }
  const uniqueMembers = Array.from(/* @__PURE__ */ new Set([user.id, ...d.memberIds]));
  if (d.kind === "dm" && uniqueMembers.length === 2) {
    const otherId = uniqueMembers.find((id2) => id2 !== user.id);
    const existing = await c.env.DB.prepare(
      `SELECT c.id FROM conversations c
       INNER JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
       INNER JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
       WHERE c.kind = 'dm' AND c.deleted_at IS NULL LIMIT 1`
    ).bind(user.id, otherId).first();
    if (existing) {
      return c.json({ id: existing.id, reused: true }, 200);
    }
  }
  const id = `c-${crypto.randomUUID().slice(0, 10)}`;
  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO conversations (id, kind, name, topic, project_id, group_label, created_by_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      d.kind,
      d.name.trim(),
      d.topic?.trim() ?? null,
      d.projectId ?? null,
      d.groupLabel ?? (d.projectId ? "Projects" : "Site"),
      user.id
    )
  ];
  for (const uid of uniqueMembers) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT OR IGNORE INTO conversation_members (conversation_id, user_id) VALUES (?, ?)`
      ).bind(id, uid)
    );
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: "conversation.create",
    entityKind: "conversation",
    entityId: id,
    projectId: d.projectId ?? null,
    after: { kind: d.kind, name: d.name.trim(), memberCount: uniqueMembers.length },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, kind: d.kind, name: d.name.trim(), memberIds: uniqueMembers }, 201);
});
chatRoutes.post("/conversations/:id/read", async (c) => {
  const user = c.get("auth");
  const convId = c.req.param("id");
  await c.env.DB.prepare(
    `UPDATE conversation_members
     SET last_read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE conversation_id = ? AND user_id = ?`
  ).bind(convId, user.id).run();
  return c.json({ ok: true });
});
chatRoutes.get("/conversations/:id/messages", async (c) => {
  const user = c.get("auth");
  const convId = c.req.param("id");
  const member = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`
  ).bind(convId, user.id).first();
  if (!member) return c.json({ error: "Not a member of this chat" }, 403);
  const rows = await c.env.DB.prepare(
    `SELECT * FROM messages WHERE conversation_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 200`
  ).bind(convId).all();
  return c.json({ messages: rows.results });
});
chatRoutes.post("/conversations/:id/messages", async (c) => {
  const user = c.get("auth");
  const convId = c.req.param("id");
  const member = await c.env.DB.prepare(
    `SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`
  ).bind(convId, user.id).first();
  if (!member) return c.json({ error: "Not a member of this chat" }, 403);
  const parsed = sendMessageSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Message body is required" }, 400);
  const d = parsed.data;
  const id = `m-${crypto.randomUUID().slice(0, 10)}`;
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO messages (id, conversation_id, sender_id, body, reply_to_id, attachments_json, mentions_json, read_by_json, links_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      convId,
      user.id,
      d.body.trim(),
      d.replyToId ?? null,
      JSON.stringify(d.attachments),
      JSON.stringify(d.mentions),
      JSON.stringify([user.id]),
      JSON.stringify(d.links)
    ),
    c.env.DB.prepare(
      `UPDATE conversations SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
    ).bind(convId),
    c.env.DB.prepare(
      `UPDATE conversation_members SET last_read_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE conversation_id = ? AND user_id = ?`
    ).bind(convId, user.id)
  ]);
  return c.json({ id, conversationId: convId, senderId: user.id, body: d.body.trim() }, 201);
});
chatRoutes.patch("/messages/:id", async (c) => {
  const user = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Message not found" }, 404);
  if (String(existing.sender_id) !== user.id) {
    return c.json({ error: "You can only edit your own messages" }, 403);
  }
  const parsed = editMessageSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Message body is required" }, 400);
  await c.env.DB.prepare(
    `UPDATE messages SET body = ?, edited_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(parsed.data.body.trim(), id).run();
  await writeAuditLog(c.env.DB, {
    actorId: user.id,
    action: "message.edit",
    entityKind: "message",
    entityId: id,
    before: { body: existing.body },
    after: { body: parsed.data.body.trim() },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
chatRoutes.delete("/messages/:id", async (c) => {
  const user = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Message not found" }, 404);
  if (String(existing.sender_id) !== user.id && user.role !== "executive" && user.role !== "project_manager") {
    return c.json({ error: "Not allowed to delete this message" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE messages SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  return c.json({ ok: true, id });
});

// src/routes/sync.ts
var syncRoutes = new Hono3();
syncRoutes.use("*", requireAuth);
var batchSchema = external_exports.object({
  mutations: external_exports.array(
    external_exports.object({
      id: external_exports.string().min(4).max(120),
      kind: external_exports.string().min(2).max(80),
      payload: external_exports.record(external_exports.unknown())
    })
  ).max(100)
});
async function applySingleMutation(db, user, kind, p) {
  const projectId = typeof p.projectId === "string" ? p.projectId : null;
  if (projectId && !canAccessProject(user, projectId)) {
    return { applied: false, error: "Forbidden project scope" };
  }
  switch (kind) {
    case "task.create": {
      const id = String(p.id || `t-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("TASK"));
      await db.prepare(
        `INSERT OR IGNORE INTO tasks (id, code, title, description, project_id, tower_id, unit_id, assignee_id, creator_id, due_date, priority, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        code,
        String(p.title || "Task"),
        String(p.description || ""),
        String(p.projectId),
        p.towerId ? String(p.towerId) : null,
        p.unitId ? String(p.unitId) : null,
        String(p.assigneeId || user.id),
        user.id,
        String(p.dueDate || p.due || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
        String(p.priority || "medium"),
        String(p.status || "todo")
      ).run();
      return { applied: true };
    }
    case "task.update": {
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, status, completed_at FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: "Task not found or forbidden" };
      const nextStatus = String(p.status || row.status);
      await db.prepare(`UPDATE tasks SET title = COALESCE(?, title), description = COALESCE(?, description), status = ?, priority = COALESCE(?, priority), assignee_id = COALESCE(?, assignee_id), due_date = COALESCE(?, due_date), completed_at = ? WHERE id = ?`).bind(
        p.title ? String(p.title) : null,
        p.description !== void 0 ? String(p.description) : null,
        nextStatus,
        p.priority ? String(p.priority) : null,
        p.assigneeId ? String(p.assigneeId) : null,
        p.dueDate || p.due ? String(p.dueDate || p.due) : null,
        nextStatus === "done" ? row.completed_at || (/* @__PURE__ */ new Date()).toISOString() : null,
        id
      ).run();
      return { applied: true };
    }
    case "task.delete": {
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, creator_id FROM tasks WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canDeleteRecord(user, String(row.creator_id), String(row.project_id))) return { applied: false, error: "Forbidden" };
      await db.prepare(`UPDATE tasks SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(id).run();
      return { applied: true };
    }
    case "issue.create": {
      const id = String(p.id || `i-${crypto.randomUUID().slice(0, 8)}`);
      const isDelay = Boolean(p.isDelayIssue || p.category === "Delay");
      const code = String(p.code || generateSafeCode(isDelay ? "DLY" : "PROB"));
      await db.prepare(
        `INSERT OR IGNORE INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue, delay_cause, delay_days)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        code,
        String(p.title || "Issue"),
        String(p.category || "Quality"),
        String(p.description || ""),
        String(p.projectId),
        p.unitId ? String(p.unitId) : null,
        String(p.location || ""),
        String(p.priority || "medium"),
        String(p.ownerId || user.id),
        user.id,
        String(p.dueDate || p.due || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
        String(p.status || "open"),
        isDelay ? 1 : 0,
        p.delayCause ? String(p.delayCause) : null,
        Number(p.delayDays || 0)
      ).run();
      return { applied: true };
    }
    case "issue.update": {
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, status, resolved_at FROM issues WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: "Issue not found or forbidden" };
      const nextStatus = String(p.status || row.status);
      await db.prepare(`UPDATE issues SET title = COALESCE(?, title), description = COALESCE(?, description), location = COALESCE(?, location), status = ?, priority = COALESCE(?, priority), owner_id = COALESCE(?, owner_id), resolved_at = ? WHERE id = ?`).bind(
        p.title ? String(p.title) : null,
        p.description !== void 0 ? String(p.description) : null,
        p.location !== void 0 ? String(p.location) : null,
        nextStatus,
        p.priority ? String(p.priority) : null,
        p.ownerId ? String(p.ownerId) : null,
        nextStatus === "resolved" ? row.resolved_at || (/* @__PURE__ */ new Date()).toISOString() : null,
        id
      ).run();
      return { applied: true };
    }
    case "ncr.update": {
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, status FROM ncrs WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: "NCR not found or forbidden" };
      const nextStatus = String(p.status || row.status);
      if (nextStatus === "closed" && !canVerifyQC(user.role)) return { applied: false, error: "QC role required" };
      await db.prepare(`UPDATE ncrs SET status = ?, rework_note = COALESCE(?, rework_note), verification_note = COALESCE(?, verification_note) WHERE id = ?`).bind(nextStatus, p.reworkNote ? String(p.reworkNote) : null, p.verificationNote ? String(p.verificationNote) : null, id).run();
      return { applied: true };
    }
    case "pass.update": {
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, status FROM material_passes WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: "Pass not found or forbidden" };
      const nextStatus = String(p.status || row.status);
      if (["approved", "issued", "gate_verified"].includes(nextStatus) && !canApprovePasses(user.role)) {
        return { applied: false, error: "Pass approval role required" };
      }
      await db.prepare(`UPDATE material_passes SET status = ?, void_reason = COALESCE(?, void_reason) WHERE id = ?`).bind(nextStatus, p.voidReason ? String(p.voidReason) : null, id).run();
      return { applied: true };
    }
    case "invoice.update": {
      if (!user.canSeeFinance) return { applied: false, error: "Finance role required" };
      const id = String(p.id || "");
      const row = await db.prepare(`SELECT project_id, status FROM invoices WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
      if (!row || !canAccessProject(user, String(row.project_id))) return { applied: false, error: "Invoice not found" };
      const nextStatus = String(p.status || row.status);
      if (["approved", "paid", "rejected"].includes(nextStatus) && !canApproveInvoices(user.role)) {
        return { applied: false, error: "Invoice approval role required" };
      }
      await db.prepare(`UPDATE invoices SET status = ?, decision_note = COALESCE(?, decision_note) WHERE id = ?`).bind(nextStatus, p.decisionNote ? String(p.decisionNote) : null, id).run();
      return { applied: true };
    }
    case "comment.create": {
      const id = String(p.id || `cm-${crypto.randomUUID().slice(0, 8)}`);
      await db.prepare(`INSERT OR IGNORE INTO comments (id, entity_kind, entity_id, author_id, body) VALUES (?, ?, ?, ?, ?)`).bind(id, String(p.entityKind || "task"), String(p.entityId || ""), user.id, String(p.body || "")).run();
      return { applied: true };
    }
    case "chat.message": {
      const convId = String(p.conversationId || "");
      const member = await db.prepare(`SELECT 1 AS ok FROM conversation_members WHERE conversation_id = ? AND user_id = ?`).bind(convId, user.id).first();
      if (!member) return { applied: false, error: "Not a conversation member" };
      const id = String(p.id || `m-${crypto.randomUUID().slice(0, 10)}`);
      await db.prepare(
        `INSERT OR IGNORE INTO messages (id, conversation_id, sender_id, body, reply_to_id, attachments_json, mentions_json, read_by_json, links_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        convId,
        user.id,
        String(p.body || ""),
        p.replyToId ? String(p.replyToId) : null,
        JSON.stringify(p.attachments || []),
        JSON.stringify(p.mentions || []),
        JSON.stringify([user.id]),
        JSON.stringify(p.links || [])
      ).run();
      return { applied: true };
    }
    case "store_request.create": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || `sr-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("MRQ"));
      await db.prepare(
        `INSERT OR IGNORE INTO store_requests (id, code, project_id, item_id, qty, unit_id, stage_id, zone_id, requested_by_id, requested_at, needed_by, note, status, issued_qty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`
      ).bind(
        id,
        code,
        String(p.projectId),
        String(p.itemId),
        Number(p.qty || 1),
        p.unitId ? String(p.unitId) : null,
        p.stageId ? String(p.stageId) : null,
        p.zoneId ? String(p.zoneId) : null,
        user.id,
        String(p.requestedAt || (/* @__PURE__ */ new Date()).toISOString()),
        String(p.neededBy || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
        p.note ? String(p.note) : null
      ).run();
      return { applied: true };
    }
    case "issue_note.create": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || `iss-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("MIN"));
      const qty = Number(p.qty || 1);
      await db.prepare(
        `INSERT OR IGNORE INTO issue_notes (id, code, project_id, request_id, item_id, qty, unit_id, stage_id, contractor_id, engineer_id, issued_by_id, taken_by, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        code,
        String(p.projectId),
        p.requestId ? String(p.requestId) : null,
        String(p.itemId),
        qty,
        p.unitId ? String(p.unitId) : null,
        p.stageId ? String(p.stageId) : null,
        p.contractorId ? String(p.contractorId) : null,
        p.engineerId ? String(p.engineerId) : null,
        user.id,
        String(p.takenBy || user.name),
        String(p.at || (/* @__PURE__ */ new Date()).toISOString())
      ).run();
      if (p.requestId) {
        const req = await db.prepare(`SELECT qty, issued_qty FROM store_requests WHERE id = ?`).bind(String(p.requestId)).first();
        if (req) {
          const next = Number(req.issued_qty || 0) + qty;
          await db.prepare(`UPDATE store_requests SET issued_qty = ?, status = ? WHERE id = ?`).bind(next, next >= Number(req.qty) ? "issued" : "part_issued", String(p.requestId)).run();
        }
      }
      return { applied: true };
    }
    case "material_return.create": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || `ret-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("RET"));
      await db.prepare(
        `INSERT OR IGNORE INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).bind(
        id,
        code,
        String(p.projectId),
        String(p.itemId),
        p.unitId ? String(p.unitId) : null,
        p.linkedTaskId ? String(p.linkedTaskId) : null,
        p.linkedIssueId ? String(p.linkedIssueId) : null,
        String(p.engineerId || user.id),
        Number(p.qty || 1),
        String(p.reason || ""),
        String(p.at || (/* @__PURE__ */ new Date()).toISOString())
      ).run();
      return { applied: true };
    }
    case "material_return.receive": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || "");
      await db.prepare(`UPDATE material_returns SET status = 'received', received_qty = ?, condition_note = COALESCE(?, condition_note), received_by_id = ?, received_at = ? WHERE id = ?`).bind(Number(p.receivedQty || 0), p.conditionNote ? String(p.conditionNote) : null, user.id, (/* @__PURE__ */ new Date()).toISOString(), id).run();
      return { applied: true };
    }
    case "indent.create": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || `ind-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("IND"));
      await db.prepare(
        `INSERT OR IGNORE INTO indents (id, code, project_id, item_id, qty, raised_by_id, raised_at, needed_by, reason, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      ).bind(
        id,
        code,
        String(p.projectId),
        String(p.itemId),
        Number(p.qty || 1),
        user.id,
        String(p.raisedAt || (/* @__PURE__ */ new Date()).toISOString()),
        String(p.neededBy || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
        String(p.reason || "")
      ).run();
      return { applied: true };
    }
    case "grn.create": {
      if (!canManageStores(user.role)) return { applied: false, error: "Stores role required" };
      const id = String(p.id || `grn-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("GRN"));
      await db.prepare(
        `INSERT OR IGNORE INTO goods_receipts (id, code, project_id, po_id, lines_json, challan, vehicle, note, received_by_id, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        code,
        String(p.projectId),
        String(p.poId),
        JSON.stringify(p.lines || []),
        String(p.challan || code),
        p.vehicle ? String(p.vehicle) : null,
        p.note ? String(p.note) : null,
        user.id,
        String(p.at || (/* @__PURE__ */ new Date()).toISOString())
      ).run();
      return { applied: true };
    }
    case "week_plan.save": {
      const id = String(p.id || `wp-${crypto.randomUUID().slice(0, 8)}`);
      await db.prepare(
        `INSERT OR REPLACE INTO week_plans (id, project_id, engineer_id, week_of, posted_at, lines_json)
           VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        String(p.projectId),
        String(p.engineerId || user.id),
        String(p.weekOf),
        String(p.postedAt || (/* @__PURE__ */ new Date()).toISOString()),
        JSON.stringify(p.lines || [])
      ).run();
      return { applied: true };
    }
    case "headcount.save": {
      const id = String(p.id || `hc-${crypto.randomUUID().slice(0, 8)}`);
      await db.prepare(
        `INSERT OR REPLACE INTO headcounts (id, project_id, engineer_id, count_date, contractors_json, note, logged_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        String(p.projectId),
        String(p.engineerId || user.id),
        String(p.date || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)),
        JSON.stringify(p.contractors || []),
        p.note ? String(p.note) : null,
        String(p.at || (/* @__PURE__ */ new Date()).toISOString())
      ).run();
      return { applied: true };
    }
    case "unit_stage.update": {
      const id = String(p.id || "");
      const now = (/* @__PURE__ */ new Date()).toISOString();
      await db.prepare(`UPDATE unit_stages SET status = ?, waiting_for = ?, updated_at = ? WHERE id = ?`).bind(String(p.status || "in_progress"), p.waitingFor ? String(p.waitingFor) : null, now, id).run();
      return { applied: true };
    }
    case "inspection.create": {
      const id = String(p.id || `ins-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("INS"));
      const now = String(p.requestedAt || (/* @__PURE__ */ new Date()).toISOString());
      await db.prepare(
        `INSERT OR IGNORE INTO inspections (id, code, project_id, unit_id, stage_id, unit_stage_id, kind, status, requested_by_id, requested_at, note, photos_json, inspector_id, round, checks_json, observations_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, 1, ?, '[]')`
      ).bind(
        id,
        code,
        String(p.projectId),
        String(p.unitId),
        String(p.stageId),
        String(p.unitStageId || ""),
        String(p.kind || "after"),
        String(p.requestedById || user.id),
        now,
        p.note ? String(p.note) : null,
        JSON.stringify(p.photos || []),
        String(p.inspectorId || "u-anitha"),
        JSON.stringify(p.checks || [])
      ).run();
      return { applied: true };
    }
    case "inspection.update": {
      const id = String(p.id || "");
      const now = (/* @__PURE__ */ new Date()).toISOString();
      await db.prepare(
        `UPDATE inspections
           SET status = COALESCE(?, status), round = COALESCE(?, round), checks_json = COALESCE(?, checks_json),
               observations_json = COALESCE(?, observations_json), photos_json = COALESCE(?, photos_json),
               decided_at = COALESCE(?, decided_at), updated_at = ?
           WHERE id = ?`
      ).bind(
        p.status ? String(p.status) : null,
        typeof p.round === "number" ? p.round : null,
        p.checks ? JSON.stringify(p.checks) : null,
        p.observations ? JSON.stringify(p.observations) : null,
        p.photos ? JSON.stringify(p.photos) : null,
        p.decidedAt ? String(p.decidedAt) : null,
        now,
        id
      ).run();
      return { applied: true };
    }
    case "safety.create": {
      if (!canManageSafety(user.role)) return { applied: false, error: "Safety role required" };
      const id = String(p.id || `saf-${crypto.randomUUID().slice(0, 8)}`);
      const code = String(p.code || generateSafeCode("SAF"));
      const now = String(p.createdAt || (/* @__PURE__ */ new Date()).toISOString());
      await db.prepare(
        `INSERT OR IGNORE INTO safety_inspections (id, code, project_id, unit_id, kind, title, location, status, severity, permit_type, permit_valid_until, attendees_count, checklist_json, notes, photos_json, conducted_by_id, assigned_to_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id,
        code,
        String(p.projectId),
        p.unitId ? String(p.unitId) : null,
        String(p.kind || "inspection"),
        String(p.title || "Safety check"),
        String(p.location || ""),
        String(p.status || "open"),
        String(p.severity || "medium"),
        p.permitType ? String(p.permitType) : null,
        p.permitValidUntil ? String(p.permitValidUntil) : null,
        Number(p.attendeesCount || 0),
        JSON.stringify(p.checklist || []),
        String(p.notes || ""),
        JSON.stringify(p.photos || []),
        user.id,
        p.assignedToId ? String(p.assignedToId) : null,
        now,
        now
      ).run();
      return { applied: true };
    }
    case "safety.update": {
      if (!canManageSafety(user.role)) return { applied: false, error: "Safety role required" };
      const id = String(p.id || "");
      await db.prepare(`UPDATE safety_inspections SET status = COALESCE(?, status), notes = COALESCE(?, notes), checklist_json = COALESCE(?, checklist_json), updated_at = ? WHERE id = ?`).bind(p.status ? String(p.status) : null, p.notes !== void 0 ? String(p.notes) : null, p.checklist ? JSON.stringify(p.checklist) : null, (/* @__PURE__ */ new Date()).toISOString(), id).run();
      return { applied: true };
    }
    default:
      return { applied: true };
  }
}
__name(applySingleMutation, "applySingleMutation");
syncRoutes.post("/mutations", async (c) => {
  const user = c.get("auth");
  const parsed = batchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid mutation batch", code: "VALIDATION_ERROR" }, 400);
  }
  const results = [];
  for (const m of parsed.data.mutations) {
    const existing = await c.env.DB.prepare(`SELECT mutation_id FROM sync_mutations WHERE mutation_id = ?`).bind(m.id).first();
    if (existing) {
      results.push({ id: m.id, status: "duplicate" });
      continue;
    }
    const outcome = await applySingleMutation(c.env.DB, user, m.kind, m.payload);
    const status = outcome.applied ? "applied" : "rejected";
    await c.env.DB.prepare(
      `INSERT INTO sync_mutations (mutation_id, user_id, kind, payload_json, status, result_json) VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(m.id, user.id, m.kind, JSON.stringify(m.payload), status, outcome.error ? JSON.stringify({ error: outcome.error }) : null).run();
    results.push({ id: m.id, status, ...outcome.error ? { error: outcome.error } : {} });
  }
  return c.json({
    ok: true,
    processed: results.length,
    results,
    syncedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
});

// src/routes/build.ts
var buildRoutes = new Hono3();
buildRoutes.use("*", requireAuth);
var updateUnitSchema = external_exports.object({
  doneThrough: external_exports.number().int().min(0).max(50).optional(),
  changeNote: external_exports.string().max(400).nullable().optional(),
  description: external_exports.string().max(2e3).optional(),
  engineerId: external_exports.string().min(1).optional(),
  modelMeta: external_exports.record(external_exports.unknown()).nullable().optional()
});
buildRoutes.patch("/units/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM units WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Unit not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateUnitSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid unit update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE units
     SET done_through = ?, change_note = ?, description = ?, engineer_id = ?, model_meta_json = ?
     WHERE id = ?`
  ).bind(
    d.doneThrough ?? existing.done_through,
    d.changeNote !== void 0 ? d.changeNote : existing.change_note,
    d.description?.trim() ?? existing.description,
    d.engineerId ?? existing.engineer_id,
    d.modelMeta !== void 0 ? d.modelMeta ? JSON.stringify(d.modelMeta) : null : existing.model_meta_json,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "unit.update",
    entityKind: "unit",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
var updateUnitStageSchema = external_exports.object({
  status: external_exports.enum(["waiting", "survey", "check_before", "in_progress", "qc", "rework", "approved"]),
  waitingFor: external_exports.string().max(200).nullable().optional(),
  inspectionId: external_exports.string().nullable().optional()
});
buildRoutes.patch("/unit-stages/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM unit_stages WHERE id = ?`).bind(id).first();
  if (!existing) return c.json({ error: "Unit stage not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateUnitStageSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid unit stage update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (d.status === "approved" && !canVerifyQC(actor.role)) {
    return c.json({ error: "Only QC, Survey, PM, or Executive can approve unit stages.", code: "FORBIDDEN" }, 403);
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const approvedAt = d.status === "approved" ? existing.approved_at || now : null;
  await c.env.DB.prepare(
    `UPDATE unit_stages
     SET status = ?, waiting_for = ?, approved_at = ?, updated_at = ?
     WHERE id = ?`
  ).bind(
    d.status,
    d.waitingFor !== void 0 ? d.waitingFor : d.status === "waiting" ? existing.waiting_for : null,
    approvedAt,
    now,
    id
  ).run();
  return c.json({ ok: true, id, status: d.status });
});
var createInspectionSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  unitId: external_exports.string().min(1),
  stageId: external_exports.string().min(1),
  unitStageId: external_exports.string().min(1),
  kind: external_exports.enum(["before", "after", "survey"]).default("after"),
  inspectorId: external_exports.string().min(1),
  note: external_exports.string().max(1e3).nullable().optional(),
  photos: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  checks: external_exports.array(external_exports.record(external_exports.unknown())).default([])
});
var updateInspectionSchema = external_exports.object({
  status: external_exports.enum(["requested", "rework", "approved"]).optional(),
  note: external_exports.string().max(1e3).nullable().optional(),
  round: external_exports.number().int().min(1).optional(),
  photos: external_exports.array(external_exports.record(external_exports.unknown())).optional(),
  checks: external_exports.array(external_exports.record(external_exports.unknown())).optional(),
  observations: external_exports.array(
    external_exports.object({
      id: external_exports.string(),
      text: external_exports.string().min(1),
      severity: external_exports.enum(["minor", "major", "critical"]).default("minor"),
      status: external_exports.enum(["open", "fixed", "closed"]).default("open"),
      ncrCode: external_exports.string().optional(),
      fixBy: external_exports.string().optional(),
      fixedNote: external_exports.string().optional(),
      raisedAt: external_exports.string().optional(),
      closedAt: external_exports.string().optional()
    }).passthrough()
  ).optional()
});
buildRoutes.get("/inspections", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC LIMIT 300`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM inspections WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 300`
  ).all();
  return c.json({
    inspections: rows.results.filter((r) => canAccessProject(user, String(r.project_id)))
  });
});
buildRoutes.post("/inspections", async (c) => {
  const actor = c.get("auth");
  const parsed = createInspectionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid inspection payload", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `ins-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("INS");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO inspections (id, code, project_id, unit_id, stage_id, unit_stage_id, kind, status, requested_by_id, requested_at, note, photos_json, inspector_id, round, checks_json, observations_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, 1, ?, '[]')`
    ).bind(
      id,
      code,
      d.projectId,
      d.unitId,
      d.stageId,
      d.unitStageId,
      d.kind,
      actor.id,
      now,
      d.note ?? null,
      JSON.stringify(d.photos),
      d.inspectorId,
      JSON.stringify(d.checks)
    ),
    c.env.DB.prepare(
      `UPDATE unit_stages SET status = ?, updated_at = ? WHERE id = ?`
    ).bind(d.kind === "survey" ? "survey" : d.kind === "before" ? "check_before" : "qc", now, d.unitStageId)
  ]);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "inspection.create",
    entityKind: "inspection",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  await notifyProjectRoles(c.env.DB, {
    projectId: d.projectId,
    actorId: actor.id,
    roles: ["qc"],
    kind: "rfi",
    title: `Inspection requested: ${code}`,
    body: `${d.kind === "before" ? "Check before start" : "Stage inspection"} ready for QC`,
    entityKind: "inspection",
    entityId: id
  });
  return c.json({ id, code, status: "requested", round: 1, ...d }, 201);
});
buildRoutes.get("/qc-dashboard/:projectId", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.param("projectId");
  if (!canAccessProject(user, projectId)) return c.json({ error: "Forbidden" }, 403);
  const [inspectionsRes, ncrsRes, qcUsersRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC LIMIT 350`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`).bind(projectId).all(),
    c.env.DB.prepare(
      `SELECT u.id, u.name, u.title FROM users u
       INNER JOIN user_project_assignments upa ON upa.user_id = u.id
       WHERE upa.project_id = ? AND u.role = 'qc' AND u.is_active = 1 AND u.deleted_at IS NULL`
    ).bind(projectId).all()
  ]);
  const now = Date.now();
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const list = inspectionsRes.results;
  const waiting = list.filter((i) => i.status === "requested");
  const slaBreached = waiting.filter((i) => now - Date.parse(String(i.requested_at)) >= 24 * 36e5);
  const rework = list.filter((i) => i.status === "rework");
  const decided = list.filter((i) => i.status === "approved" || i.status === "rework");
  const firstPassApproved = list.filter((i) => i.status === "approved" && Number(i.round || 1) === 1);
  const passRatePct = decided.length > 0 ? Math.round(firstPassApproved.length / decided.length * 100) : 100;
  const openNcrs = ncrsRes.results.filter((n) => n.status !== "closed" && n.status !== "void");
  const overdueNcrs = openNcrs.filter((n) => String(n.fix_by || "") < today);
  return c.json({
    projectId,
    kpis: {
      waitingCount: waiting.length,
      slaBreachedCount: slaBreached.length,
      reworkCount: rework.length,
      openNcrsCount: openNcrs.length,
      overdueNcrsCount: overdueNcrs.length,
      passRatePct
    },
    workload: qcUsersRes.results.map((u) => ({
      inspectorId: u.id,
      name: u.name,
      title: u.title,
      waiting: waiting.filter((i) => i.inspector_id === u.id).length,
      rework: rework.filter((i) => i.inspector_id === u.id).length
    }))
  });
});
buildRoutes.patch("/inspections/:id/reassign", async (c) => {
  const actor = c.get("auth");
  if (!canVerifyQC(actor.role)) return c.json({ error: "QC Manager, PM, Lead, or Executive required" }, 403);
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  if (!body?.inspectorId) return c.json({ error: "inspectorId is required" }, 400);
  const existing = await c.env.DB.prepare(`SELECT project_id, code FROM inspections WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Inspection not found" }, 404);
  if (!canAccessProject(actor, existing.project_id)) return c.json({ error: "Forbidden" }, 403);
  await c.env.DB.prepare(`UPDATE inspections SET inspector_id = ?, updated_at = ? WHERE id = ?`).bind(body.inspectorId, (/* @__PURE__ */ new Date()).toISOString(), id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "inspection.reassign",
    entityKind: "inspection",
    entityId: id,
    projectId: existing.project_id,
    after: { inspectorId: body.inspectorId },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, inspectorId: body.inspectorId });
});
buildRoutes.post("/report-snapshots", async (c) => {
  const actor = c.get("auth");
  const body = await c.req.json().catch(() => null);
  if (!body?.projectId || !body.metrics) return c.json({ error: "projectId and metrics required" }, 400);
  if (!canAccessProject(actor, body.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `snap-${crypto.randomUUID().slice(0, 8)}`;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO report_snapshots (id, project_id, by_id, metrics_json, created_at) VALUES (?, ?, ?, ?, ?)`
  ).bind(id, body.projectId, actor.id, JSON.stringify(body.metrics), now).run();
  return c.json({ id, projectId: body.projectId, at: now }, 201);
});
buildRoutes.patch("/inspections/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM inspections WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Inspection not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateInspectionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid inspection update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  if (nextStatus === "approved" && existing.status !== "approved" && !canVerifyQC(actor.role)) {
    return c.json({ error: "Only QC, Survey, PM, or Executive can approve inspections.", code: "FORBIDDEN" }, 403);
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const decidedAt = nextStatus === "approved" || nextStatus === "rework" ? existing.decided_at || now : null;
  const stmts = [
    c.env.DB.prepare(
      `UPDATE inspections
       SET status = ?, note = ?, round = ?, photos_json = ?, checks_json = ?, observations_json = ?, decided_at = ?, updated_at = ?
       WHERE id = ?`
    ).bind(
      nextStatus,
      d.note !== void 0 ? d.note : existing.note,
      d.round ?? existing.round,
      d.photos ? JSON.stringify(d.photos) : existing.photos_json,
      d.checks ? JSON.stringify(d.checks) : existing.checks_json,
      d.observations ? JSON.stringify(d.observations) : existing.observations_json,
      decidedAt,
      now,
      id
    )
  ];
  if (d.status) {
    const nextStageStatus = nextStatus === "approved" ? "approved" : nextStatus === "rework" ? "rework" : "qc";
    stmts.push(
      c.env.DB.prepare(
        `UPDATE unit_stages SET status = ?, approved_at = COALESCE(approved_at, ?), updated_at = ? WHERE id = ?`
      ).bind(nextStageStatus, nextStatus === "approved" ? now : null, now, String(existing.unit_stage_id))
    );
  }
  if (d.observations) {
    for (const obs of d.observations) {
      if (obs.severity === "major" || obs.severity === "critical") {
        const ncrId = `ncr-${obs.id}`;
        const ncrCode = obs.ncrCode || generateSafeCode("NCR");
        const ncrStatus = obs.status === "closed" ? "closed" : obs.status === "fixed" ? "awaiting_qc" : "open";
        const fixBy = obs.fixBy || new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO ncrs (id, ncr_code, project_id, unit_id, stage_id, inspection_id, observation_id, title, description, severity, location, root_cause, capa_action, status, rework_round, raised_by_id, assigned_to_id, fix_by, rework_note, closed_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               severity = excluded.severity,
               status = excluded.status,
               rework_round = excluded.rework_round,
               rework_note = COALESCE(excluded.rework_note, ncrs.rework_note),
               closed_at = COALESCE(excluded.closed_at, ncrs.closed_at)`
          ).bind(
            ncrId,
            ncrCode,
            String(existing.project_id),
            String(existing.unit_id),
            String(existing.stage_id),
            id,
            obs.id,
            obs.text,
            `Synced from QC inspection ${String(existing.code)}.`,
            obs.severity,
            String(existing.unit_id),
            ncrStatus,
            d.round ?? Number(existing.round || 1),
            String(existing.inspector_id),
            String(existing.requested_by_id),
            fixBy,
            obs.fixedNote ?? null,
            obs.closedAt ?? (ncrStatus === "closed" ? now : null)
          )
        );
      }
    }
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "inspection.update",
    entityKind: "inspection",
    entityId: id,
    projectId: String(existing.project_id),
    after: { status: nextStatus, round: d.round },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: nextStatus });
});
var createRfiSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  workPackageId: external_exports.string().nullable().optional(),
  subject: external_exports.string().min(2).max(200),
  question: external_exports.string().min(2).max(2e3),
  drawingRef: external_exports.string().max(120).default(""),
  sentToId: external_exports.string().min(1),
  ownerId: external_exports.string().min(1).optional(),
  responseBy: external_exports.string().min(8),
  priority: external_exports.enum(["critical", "high", "medium", "low"]).default("medium")
});
var updateRfiSchema = createRfiSchema.partial().extend({
  status: external_exports.enum(["open", "answered", "closed"]).optional(),
  response: external_exports.record(external_exports.unknown()).nullable().optional()
});
buildRoutes.get("/rfis", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  const rows = projectId ? await c.env.DB.prepare(`SELECT * FROM rfis WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`).bind(projectId).all() : await c.env.DB.prepare(`SELECT * FROM rfis WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`).all();
  return c.json({ rfis: rows.results.filter((r) => canAccessProject(user, String(r.project_id))) });
});
buildRoutes.post("/rfis", async (c) => {
  const actor = c.get("auth");
  const parsed = createRfiSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid RFI payload", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `rfi-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("RFI");
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  await c.env.DB.prepare(
    `INSERT INTO rfis (id, code, subject, question, project_id, tower_id, work_package_id, drawing_ref, raised_by_id, owner_id, sent_to_id, raised_on, response_by, status, priority)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
  ).bind(
    id,
    code,
    d.subject.trim(),
    d.question.trim(),
    d.projectId,
    d.towerId ?? null,
    d.workPackageId ?? null,
    d.drawingRef.trim(),
    actor.id,
    d.ownerId ?? actor.id,
    d.sentToId,
    today,
    d.responseBy,
    d.priority
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "rfi.create",
    entityKind: "rfi",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, status: "open", ...d }, 201);
});
buildRoutes.patch("/rfis/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM rfis WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "RFI not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateRfiSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid RFI update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE rfis
     SET subject = ?, question = ?, drawing_ref = ?, sent_to_id = ?, owner_id = ?, response_by = ?,
         priority = ?, status = ?, response_json = ?
     WHERE id = ?`
  ).bind(
    d.subject?.trim() ?? existing.subject,
    d.question?.trim() ?? existing.question,
    d.drawingRef?.trim() ?? existing.drawing_ref,
    d.sentToId ?? existing.sent_to_id,
    d.ownerId ?? existing.owner_id,
    d.responseBy ?? existing.response_by,
    d.priority ?? existing.priority,
    d.status ?? existing.status,
    d.response !== void 0 ? d.response ? JSON.stringify(d.response) : null : existing.response_json,
    id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "rfi.update",
    entityKind: "rfi",
    entityId: id,
    projectId: String(existing.project_id),
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
buildRoutes.delete("/rfis/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM rfis WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "RFI not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this RFI", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(`UPDATE rfis SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "rfi.delete",
    entityKind: "rfi",
    entityId: id,
    projectId: String(existing.project_id),
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id });
});
var dprSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  location: external_exports.string().min(1).max(160),
  reportDate: external_exports.string().min(8),
  workCompleted: external_exports.string().max(4e3).default(""),
  quantities: external_exports.string().max(2e3).default(""),
  workforce: external_exports.number().int().min(0).default(0),
  equipment: external_exports.string().max(1e3).default(""),
  blockers: external_exports.string().max(1e3).default(""),
  safety: external_exports.string().max(1e3).default(""),
  photos: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  crews: external_exports.array(external_exports.record(external_exports.unknown())).nullable().optional(),
  status: external_exports.enum(["draft", "submitted", "reviewed"]).default("draft"),
  reviewNote: external_exports.string().max(1e3).nullable().optional()
});
buildRoutes.post("/dprs", async (c) => {
  const actor = c.get("auth");
  const parsed = dprSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid DPR payload", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `dpr-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("DPR");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO daily_reports (id, code, project_id, tower_id, location, report_date, work_completed, quantities, workforce, equipment, blockers, safety, photos_json, crews_json, status, created_by_id, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.projectId,
    d.towerId ?? null,
    d.location.trim(),
    d.reportDate,
    d.workCompleted.trim(),
    d.quantities.trim(),
    d.workforce,
    d.equipment.trim(),
    d.blockers.trim(),
    d.safety.trim(),
    JSON.stringify(d.photos),
    d.crews ? JSON.stringify(d.crews) : null,
    d.status,
    actor.id,
    d.status === "submitted" ? now : null
  ).run();
  return c.json({ id, code, ...d }, 201);
});
buildRoutes.patch("/dprs/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM daily_reports WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "DPR not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = dprSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid DPR update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `UPDATE daily_reports
     SET location = ?, work_completed = ?, quantities = ?, workforce = ?, equipment = ?, blockers = ?, safety = ?,
         photos_json = ?, crews_json = ?, status = ?, submitted_at = COALESCE(submitted_at, ?),
         reviewed_by_id = COALESCE(reviewed_by_id, ?), reviewed_at = COALESCE(reviewed_at, ?), review_note = ?
     WHERE id = ?`
  ).bind(
    d.location?.trim() ?? existing.location,
    d.workCompleted?.trim() ?? existing.work_completed,
    d.quantities?.trim() ?? existing.quantities,
    d.workforce ?? existing.workforce,
    d.equipment?.trim() ?? existing.equipment,
    d.blockers?.trim() ?? existing.blockers,
    d.safety?.trim() ?? existing.safety,
    d.photos ? JSON.stringify(d.photos) : existing.photos_json,
    d.crews !== void 0 ? d.crews ? JSON.stringify(d.crews) : null : existing.crews_json,
    nextStatus,
    nextStatus === "submitted" ? now : null,
    nextStatus === "reviewed" ? actor.id : null,
    nextStatus === "reviewed" ? now : null,
    d.reviewNote !== void 0 ? d.reviewNote : existing.review_note,
    id
  ).run();
  return c.json({ ok: true, id, status: nextStatus });
});
buildRoutes.delete("/dprs/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM daily_reports WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "DPR not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this DPR", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(`UPDATE daily_reports SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).bind(id).run();
  return c.json({ ok: true, id });
});
var commentSchema = external_exports.object({
  entityKind: external_exports.string().min(2).max(40),
  entityId: external_exports.string().min(1).max(80),
  body: external_exports.string().min(1).max(2e3)
});
buildRoutes.post("/comments", async (c) => {
  const actor = c.get("auth");
  const parsed = commentSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid comment", code: "VALIDATION_ERROR" }, 400);
  const id = `cm-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.DB.prepare(
    `INSERT INTO comments (id, entity_kind, entity_id, author_id, body) VALUES (?, ?, ?, ?, ?)`
  ).bind(id, parsed.data.entityKind, parsed.data.entityId, actor.id, parsed.data.body.trim()).run();
  return c.json({ id, ...parsed.data, authorId: actor.id }, 201);
});
var siteUpdateSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  workPackageId: external_exports.string().nullable().optional(),
  type: external_exports.enum(["progress", "workforce", "photos"]).default("progress"),
  title: external_exports.string().min(2).max(200),
  note: external_exports.string().max(2e3).default(""),
  payload: external_exports.record(external_exports.unknown()).nullable().optional()
});
buildRoutes.post("/site-updates", async (c) => {
  const actor = c.get("auth");
  const parsed = siteUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid site update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `su-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("UPD");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO site_updates (id, code, type, title, note, project_id, tower_id, work_package_id, by_id, at, payload_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.type,
    d.title.trim(),
    d.note.trim(),
    d.projectId,
    d.towerId ?? null,
    d.workPackageId ?? null,
    actor.id,
    now,
    d.payload ? JSON.stringify(d.payload) : null
  ).run();
  return c.json({ id, code, at: now, ...d }, 201);
});
var headcountSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  countDate: external_exports.string().min(8),
  contractors: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  note: external_exports.string().max(500).nullable().optional()
});
buildRoutes.post("/headcounts", async (c) => {
  const actor = c.get("auth");
  const parsed = headcountSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid headcount", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `hc-${d.projectId}-${d.countDate}`;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT OR REPLACE INTO headcounts (id, project_id, engineer_id, count_date, contractors_json, note, logged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, d.projectId, actor.id, d.countDate, JSON.stringify(d.contractors), d.note ?? null, now).run();
  return c.json({ id, ...d }, 201);
});

// src/routes/stores.ts
var storesRoutes = new Hono3();
storesRoutes.use("*", requireAuth);
var storeReqCreateSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  itemId: external_exports.string().min(1),
  qty: external_exports.number().positive(),
  unitId: external_exports.string().nullable().optional(),
  stageId: external_exports.string().nullable().optional(),
  zoneId: external_exports.string().nullable().optional(),
  neededBy: external_exports.string().min(8),
  note: external_exports.string().max(1e3).nullable().optional()
});
var storeReqUpdateSchema = storeReqCreateSchema.partial().extend({
  status: external_exports.enum(["open", "part_issued", "issued", "rejected", "cancelled"]).optional(),
  issuedQty: external_exports.number().min(0).optional(),
  rejectNote: external_exports.string().max(400).nullable().optional()
});
storesRoutes.get("/requests", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM store_requests WHERE project_id = ? AND deleted_at IS NULL ORDER BY requested_at DESC`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM store_requests WHERE deleted_at IS NULL ORDER BY requested_at DESC LIMIT 200`
  ).all();
  return c.json({ requests: rows.results.filter((r) => canAccessProject(user, String(r.project_id))) });
});
storesRoutes.post("/requests", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = storeReqCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid store request", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const itemExists = await c.env.DB.prepare(`SELECT id FROM boq_items WHERE id = ? AND project_id = ? AND deleted_at IS NULL`).bind(d.itemId, d.projectId).first();
  if (!itemExists) {
    return c.json({ error: "BOQ item not found in this project", code: "INVALID_BOQ_ITEM" }, 400);
  }
  const id = `sr-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("MRQ");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO store_requests (id, code, project_id, item_id, qty, unit_id, stage_id, zone_id, requested_by_id, requested_at, needed_by, note, status, issued_qty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`
  ).bind(
    id,
    code,
    d.projectId,
    d.itemId,
    d.qty,
    d.unitId ?? null,
    d.stageId ?? null,
    d.zoneId ?? null,
    actor.id,
    now,
    d.neededBy,
    d.note ?? null
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "store_request.create",
    entityKind: "store_request",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, status: "open", ...d }, 201);
});
storesRoutes.patch("/requests/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM store_requests WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Store request not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = storeReqUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE store_requests
     SET qty = ?, needed_by = ?, note = ?, status = ?, issued_qty = ?, reject_note = ?
     WHERE id = ?`
  ).bind(
    d.qty ?? existing.qty,
    d.neededBy ?? existing.needed_by,
    d.note !== void 0 ? d.note : existing.note,
    d.status ?? existing.status,
    d.issuedQty ?? existing.issued_qty,
    d.rejectNote !== void 0 ? d.rejectNote : existing.reject_note,
    id
  ).run();
  return c.json({ ok: true, id });
});
storesRoutes.delete("/requests/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM store_requests WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Store request not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.requested_by_id), String(existing.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE store_requests SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  return c.json({ ok: true, id });
});
var indentSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  itemId: external_exports.string().min(1),
  qty: external_exports.number().positive(),
  neededBy: external_exports.string().min(8),
  reason: external_exports.string().max(1e3).default(""),
  status: external_exports.enum(["pending", "ordered", "rejected", "cancelled"]).optional(),
  poId: external_exports.string().nullable().optional()
});
storesRoutes.post("/indents", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = indentSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid indent", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const itemExists = await c.env.DB.prepare(`SELECT id FROM boq_items WHERE id = ? AND project_id = ? AND deleted_at IS NULL`).bind(d.itemId, d.projectId).first();
  if (!itemExists) {
    return c.json({ error: "BOQ item not found in this project", code: "INVALID_BOQ_ITEM" }, 400);
  }
  const id = `ind-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("IND");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO indents (id, code, project_id, item_id, qty, raised_by_id, raised_at, needed_by, reason, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
  ).bind(id, code, d.projectId, d.itemId, d.qty, actor.id, now, d.neededBy, d.reason.trim()).run();
  return c.json({ id, code, status: "pending", ...d }, 201);
});
storesRoutes.patch("/indents/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM indents WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Indent not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = indentSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid indent update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE indents SET qty = ?, needed_by = ?, reason = ?, status = ?, po_id = ? WHERE id = ?`
  ).bind(
    d.qty ?? existing.qty,
    d.neededBy ?? existing.needed_by,
    d.reason?.trim() ?? existing.reason,
    d.status ?? existing.status,
    d.poId !== void 0 ? d.poId : existing.po_id,
    id
  ).run();
  return c.json({ ok: true, id });
});
storesRoutes.delete("/indents/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM indents WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Indent not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.raised_by_id), String(existing.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE indents SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  return c.json({ ok: true, id });
});
var mrSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  towerId: external_exports.string().nullable().optional(),
  workPackageId: external_exports.string().nullable().optional(),
  material: external_exports.string().min(2).max(160),
  spec: external_exports.string().max(160).default(""),
  qty: external_exports.number().positive(),
  unit: external_exports.string().min(1).max(32),
  requiredBy: external_exports.string().min(8),
  urgency: external_exports.enum(["normal", "urgent", "critical"]).default("normal"),
  reason: external_exports.string().max(1e3).default(""),
  procurementId: external_exports.string().min(1).default("u-sneha"),
  vendorId: external_exports.string().nullable().optional(),
  stage: external_exports.enum([
    "pm_review",
    "procurement",
    "vendor_confirmed",
    "po_created",
    "delivery",
    "fulfilled",
    "changes_requested",
    "rejected"
  ]).optional()
});
storesRoutes.post("/material-requests", async (c) => {
  const actor = c.get("auth");
  const parsed = mrSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid material request", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `mr-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("REQ");
  await c.env.DB.prepare(
    `INSERT INTO material_requests (id, code, project_id, tower_id, work_package_id, material, spec, qty, unit, required_by, urgency, reason, stage, created_by_id, procurement_id, vendor_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.projectId,
    d.towerId ?? null,
    d.workPackageId ?? null,
    d.material.trim(),
    d.spec.trim(),
    d.qty,
    d.unit.trim(),
    d.requiredBy,
    d.urgency,
    d.reason.trim(),
    d.stage ?? "pm_review",
    actor.id,
    d.procurementId,
    d.vendorId ?? null
  ).run();
  return c.json({ id, code, stage: d.stage ?? "pm_review", ...d }, 201);
});
storesRoutes.patch("/material-requests/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM material_requests WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Material request not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = mrSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  await c.env.DB.prepare(
    `UPDATE material_requests
     SET material = ?, spec = ?, qty = ?, unit = ?, required_by = ?, urgency = ?, reason = ?, stage = ?, vendor_id = ?
     WHERE id = ?`
  ).bind(
    d.material?.trim() ?? existing.material,
    d.spec?.trim() ?? existing.spec,
    d.qty ?? existing.qty,
    d.unit?.trim() ?? existing.unit,
    d.requiredBy ?? existing.required_by,
    d.urgency ?? existing.urgency,
    d.reason?.trim() ?? existing.reason,
    d.stage ?? existing.stage,
    d.vendorId !== void 0 ? d.vendorId : existing.vendor_id,
    id
  ).run();
  return c.json({ ok: true, id });
});
storesRoutes.delete("/material-requests/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM material_requests WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Material request not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE material_requests SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  return c.json({ ok: true, id });
});
var poSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  vendorId: external_exports.string().min(1),
  poScope: external_exports.enum(["project", "store"]).default("project"),
  towerId: external_exports.string().nullable().optional(),
  description: external_exports.string().max(1e3).default(""),
  lines: external_exports.array(external_exports.record(external_exports.unknown())).min(1),
  totalInr: external_exports.number().int().min(0).default(0),
  deliveryDate: external_exports.string().min(8),
  mrIds: external_exports.array(external_exports.string()).default([]),
  indentIds: external_exports.array(external_exports.string()).default([]),
  status: external_exports.enum(["pending", "approved", "rejected", "changes_requested", "part_received", "received", "cancelled"]).optional()
});
storesRoutes.get("/purchase-orders", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM purchase_orders WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM purchase_orders WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`
  ).all();
  return c.json({
    purchaseOrders: rows.results.filter((r) => canAccessProject(user, String(r.project_id))).map((r) => stripPurchaseOrderFinancials(r, user.canSeeFinance))
  });
});
storesRoutes.post("/purchase-orders", async (c) => {
  const actor = c.get("auth");
  if (!canManageProcurement(actor.role)) return c.json({ error: "Procurement access required", code: "FORBIDDEN" }, 403);
  const parsed = poSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid purchase order", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `po-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode(d.poScope === "store" ? "SPO" : "PO");
  await c.env.DB.prepare(
    `INSERT INTO purchase_orders (id, code, po_scope, vendor_id, project_id, tower_id, description, lines_json, total_inr, status, delivery_date, mr_ids_json, indent_ids_json, created_by_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.poScope,
    d.vendorId,
    d.projectId,
    d.towerId ?? null,
    d.description.trim(),
    JSON.stringify(d.lines),
    d.totalInr,
    d.status ?? "pending",
    d.deliveryDate,
    JSON.stringify(d.mrIds),
    JSON.stringify(d.indentIds),
    actor.id
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "po.create",
    entityKind: "purchase_order",
    entityId: id,
    projectId: d.projectId,
    after: { code, totalInr: d.totalInr, vendorId: d.vendorId },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, status: d.status ?? "pending", ...d }, 201);
});
storesRoutes.patch("/purchase-orders/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageProcurement(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Purchase order not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = poSchema.partial().safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid PO update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const nextStatus = d.status ?? String(existing.status);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `UPDATE purchase_orders
     SET vendor_id = ?, description = ?, lines_json = ?, total_inr = ?, status = ?, delivery_date = ?,
         decided_by_id = COALESCE(decided_by_id, ?), decided_at = COALESCE(decided_at, ?)
     WHERE id = ?`
  ).bind(
    d.vendorId ?? existing.vendor_id,
    d.description?.trim() ?? existing.description,
    d.lines ? JSON.stringify(d.lines) : existing.lines_json,
    d.totalInr ?? existing.total_inr,
    nextStatus,
    d.deliveryDate ?? existing.delivery_date,
    nextStatus === "approved" || nextStatus === "rejected" ? actor.id : null,
    nextStatus === "approved" || nextStatus === "rejected" ? now : null,
    id
  ).run();
  return c.json({ ok: true, id, status: nextStatus });
});
storesRoutes.delete("/purchase-orders/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Purchase order not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.created_by_id), String(existing.project_id))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE purchase_orders SET status = 'cancelled', deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  return c.json({ ok: true, id });
});
var grnSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  poId: external_exports.string().min(1),
  lines: external_exports.array(external_exports.record(external_exports.unknown())).min(1),
  challan: external_exports.string().min(1).max(120),
  vehicle: external_exports.string().max(40).nullable().optional(),
  note: external_exports.string().max(500).nullable().optional()
});
storesRoutes.post("/grns", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = grnSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid GRN", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `grn-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("GRN");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const poRow = await c.env.DB.prepare(`SELECT lines_json FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`).bind(d.poId).first();
  const prevGrns = await c.env.DB.prepare(
    `SELECT lines_json FROM goods_receipts WHERE po_id = ? AND deleted_at IS NULL`
  ).bind(d.poId).all();
  let nextPoStatus = "part_received";
  if (poRow) {
    try {
      const poLines = JSON.parse(poRow.lines_json);
      const acceptedByItem = /* @__PURE__ */ new Map();
      const addLines = /* @__PURE__ */ __name((arr) => {
        for (const l of arr) {
          const itemId = String(l.itemId || "");
          const acc = Number(l.accepted ?? l.received ?? 0);
          if (itemId) acceptedByItem.set(itemId, (acceptedByItem.get(itemId) || 0) + acc);
        }
      }, "addLines");
      for (const g of prevGrns.results) {
        addLines(JSON.parse(g.lines_json));
      }
      addLines(d.lines);
      const fullyReceived = poLines.length > 0 && poLines.every((pl) => pl.itemId && (acceptedByItem.get(pl.itemId) || 0) >= Number(pl.qty || 0));
      nextPoStatus = fullyReceived ? "received" : "part_received";
    } catch {
    }
  }
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO goods_receipts (id, code, project_id, po_id, lines_json, challan, vehicle, note, received_by_id, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      code,
      d.projectId,
      d.poId,
      JSON.stringify(d.lines),
      d.challan.trim(),
      d.vehicle ?? null,
      d.note ?? null,
      actor.id,
      now
    ),
    c.env.DB.prepare(`UPDATE purchase_orders SET status = ? WHERE id = ?`).bind(nextPoStatus, d.poId)
  ]);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "grn.create",
    entityKind: "grn",
    entityId: id,
    projectId: d.projectId,
    after: { code, poId: d.poId, nextPoStatus, challan: d.challan },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, at: now, poStatus: nextPoStatus, ...d }, 201);
});
storesRoutes.get("/dashboard/:projectId", async (c) => {
  const actor = c.get("auth");
  const projectId = c.req.param("projectId");
  if (!canAccessProject(actor, projectId)) return c.json({ error: "Forbidden" }, 403);
  const [boqRes, reqRes, retRes, indRes, poRes, noteRes, grnRes] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM boq_items WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT * FROM store_requests WHERE project_id = ? AND status IN ('open','part_issued') AND deleted_at IS NULL ORDER BY needed_by ASC`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT * FROM material_returns WHERE project_id = ? AND status = 'pending' AND deleted_at IS NULL ORDER BY at DESC`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT * FROM indents WHERE project_id = ? AND status = 'pending' AND deleted_at IS NULL ORDER BY needed_by ASC`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE project_id = ? AND po_scope = 'store' AND status IN ('approved','part_received') AND deleted_at IS NULL ORDER BY delivery_date ASC`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT item_id, qty, at FROM issue_notes WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all(),
    c.env.DB.prepare(`SELECT lines_json FROM goods_receipts WHERE project_id = ? AND deleted_at IS NULL`).bind(projectId).all()
  ]);
  const receivedByItem = /* @__PURE__ */ new Map();
  for (const g of grnRes.results) {
    try {
      for (const l of JSON.parse(g.lines_json)) {
        if (l.itemId) receivedByItem.set(l.itemId, (receivedByItem.get(l.itemId) || 0) + Number(l.accepted || 0));
      }
    } catch {
    }
  }
  const issuedByItem = /* @__PURE__ */ new Map();
  const recentBurnByItem = /* @__PURE__ */ new Map();
  const weekAgo = Date.now() - 7 * 864e5;
  for (const n of noteRes.results) {
    issuedByItem.set(n.item_id, (issuedByItem.get(n.item_id) || 0) + Number(n.qty || 0));
    if (new Date(n.at).getTime() >= weekAgo) {
      recentBurnByItem.set(n.item_id, (recentBurnByItem.get(n.item_id) || 0) + Number(n.qty || 0));
    }
  }
  let lowStockCount = 0;
  for (const b of boqRes.results) {
    const id = String(b.id);
    let carried = { received: 0, issued: 0 };
    try {
      carried = JSON.parse(String(b.carried_json || "{}"));
    } catch {
    }
    const inStore = (carried.received || 0) + (receivedByItem.get(id) || 0) - ((carried.issued || 0) + (issuedByItem.get(id) || 0));
    const dailyRate = (recentBurnByItem.get(id) || 0) / 7;
    const daysLeft = dailyRate > 0 ? Math.floor(Math.max(0, inStore) / dailyRate) : inStore <= 0 ? 0 : 999;
    if (inStore <= 0 || daysLeft <= 7) lowStockCount++;
  }
  return c.json({
    projectId,
    kpis: {
      toIssue: reqRes.results.length,
      lowStock: lowStockCount,
      comingIn: poRes.results.length,
      pendingReturns: retRes.results.length,
      pendingIndents: indRes.results.length
    },
    openRequests: reqRes.results,
    pendingReturns: retRes.results,
    incomingOrders: poRes.results.map((po) => stripPurchaseOrderFinancials(po, actor.canSeeFinance))
  });
});
var issueNoteSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  requestId: external_exports.string().nullable().optional(),
  passId: external_exports.string().nullable().optional(),
  itemId: external_exports.string().min(1),
  qty: external_exports.number().positive(),
  unitId: external_exports.string().nullable().optional(),
  stageId: external_exports.string().nullable().optional(),
  contractorId: external_exports.string().nullable().optional(),
  engineerId: external_exports.string().nullable().optional(),
  takenBy: external_exports.string().min(1).max(120)
});
storesRoutes.post("/issue-notes", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = issueNoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid issue note", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `iss-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("MIN");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO issue_notes (id, code, project_id, request_id, pass_id, item_id, qty, unit_id, stage_id, contractor_id, engineer_id, issued_by_id, taken_by, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      code,
      d.projectId,
      d.requestId ?? null,
      d.passId ?? null,
      d.itemId,
      d.qty,
      d.unitId ?? null,
      d.stageId ?? null,
      d.contractorId ?? null,
      d.engineerId ?? null,
      actor.id,
      d.takenBy.trim(),
      now
    )
  ];
  let reqStatus;
  if (d.requestId) {
    const req = await c.env.DB.prepare(
      `SELECT qty, issued_qty, requested_by_id FROM store_requests WHERE id = ? AND deleted_at IS NULL`
    ).bind(d.requestId).first();
    if (req) {
      const nextIssued = Number(req.issued_qty || 0) + d.qty;
      reqStatus = nextIssued >= Number(req.qty) ? "issued" : "part_issued";
      stmts.push(
        c.env.DB.prepare(`UPDATE store_requests SET issued_qty = ?, status = ? WHERE id = ?`).bind(
          nextIssued,
          reqStatus,
          d.requestId
        )
      );
      stmts.push(
        c.env.DB.prepare(
          `INSERT INTO notifications (id, user_id, kind, title, body, entity_kind, entity_id, project_id)
           VALUES (?, ?, 'material', ?, ?, 'store_request', ?, ?)`
        ).bind(
          `n-${crypto.randomUUID().slice(0, 8)}`,
          req.requested_by_id,
          `Material issued (${code})`,
          `${d.qty} issued to ${d.takenBy.trim()} from site store.`,
          d.requestId,
          d.projectId
        )
      );
    }
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "issue_note.create",
    entityKind: "issue_note",
    entityId: id,
    projectId: d.projectId,
    after: { code, requestId: d.requestId, itemId: d.itemId, qty: d.qty, takenBy: d.takenBy },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, at: now, requestStatus: reqStatus, ...d }, 201);
});
var returnCreateSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  itemId: external_exports.string().min(1),
  unitId: external_exports.string().nullable().optional(),
  linkedTaskId: external_exports.string().nullable().optional(),
  linkedIssueId: external_exports.string().nullable().optional(),
  engineerId: external_exports.string().optional(),
  qty: external_exports.number().positive(),
  reason: external_exports.string().max(600).default("")
});
var returnReceiveSchema = external_exports.object({
  receivedQty: external_exports.number().min(0),
  conditionNote: external_exports.string().max(600).nullable().optional()
});
storesRoutes.post("/returns", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = returnCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid return", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `ret-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("RET");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).bind(
    id,
    code,
    d.projectId,
    d.itemId,
    d.unitId ?? null,
    d.linkedTaskId ?? null,
    d.linkedIssueId ?? null,
    d.engineerId || actor.id,
    d.qty,
    d.reason.trim(),
    now
  ).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "material_return.create",
    entityKind: "material_return",
    entityId: id,
    projectId: d.projectId,
    after: { code, ...d },
    ipHash: c.get("ipHash")
  });
  return c.json({ id, code, status: "pending", at: now, ...d }, 201);
});
storesRoutes.patch("/returns/:id/receive", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    `SELECT * FROM material_returns WHERE id = ? AND deleted_at IS NULL`
  ).bind(id).first();
  if (!existing) return c.json({ error: "Return note not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = returnReceiveSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid received quantity", code: "VALIDATION_ERROR" }, 400);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `UPDATE material_returns
     SET status = 'received', received_qty = ?, condition_note = ?, received_by_id = ?, received_at = ?
     WHERE id = ?`
  ).bind(parsed.data.receivedQty, parsed.data.conditionNote ?? null, actor.id, now, id).run();
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "material_return.receive",
    entityKind: "material_return",
    entityId: id,
    projectId: String(existing.project_id),
    before: existing,
    after: { receivedQty: parsed.data.receivedQty, conditionNote: parsed.data.conditionNote },
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: "received", receivedQty: parsed.data.receivedQty, receivedAt: now });
});
var materialUseSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  itemId: external_exports.string().min(1),
  unitId: external_exports.string().min(1),
  stageId: external_exports.string().nullable().optional(),
  used: external_exports.number().min(0).default(0),
  rework: external_exports.number().min(0).default(0),
  wasted: external_exports.number().min(0).default(0),
  returned: external_exports.number().min(0).default(0),
  moved: external_exports.number().min(0).default(0),
  movedToUnitId: external_exports.string().nullable().optional(),
  reworkInspectionId: external_exports.string().nullable().optional(),
  linkedTaskId: external_exports.string().nullable().optional(),
  linkedIssueId: external_exports.string().nullable().optional(),
  note: external_exports.string().max(600).nullable().optional()
});
storesRoutes.post("/material-uses", async (c) => {
  const actor = c.get("auth");
  if (!canManageStores(actor.role)) return c.json({ error: "Forbidden" }, 403);
  const parsed = materialUseSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid material use log", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `use-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("USE");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let returnId = null;
  let returnCode = null;
  const stmts = [];
  if (d.returned > 0) {
    returnId = `ret-${crypto.randomUUID().slice(0, 8)}`;
    returnCode = generateSafeCode("RET");
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO material_returns (id, code, project_id, item_id, unit_id, linked_task_id, linked_issue_id, engineer_id, qty, reason, status, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).bind(
        returnId,
        returnCode,
        d.projectId,
        d.itemId,
        d.unitId,
        d.linkedTaskId ?? null,
        d.linkedIssueId ?? null,
        actor.id,
        d.returned,
        d.note?.trim() || "Extra material returned from site work",
        now
      )
    );
  }
  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO material_uses (id, code, project_id, item_id, unit_id, stage_id, engineer_id, used_qty, rework_qty, wasted_qty, returned_qty, moved_qty, moved_to_unit_id, rework_inspection_id, return_id, note, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      code,
      d.projectId,
      d.itemId,
      d.unitId,
      d.stageId ?? null,
      actor.id,
      d.used,
      d.rework,
      d.wasted,
      d.returned,
      d.moved,
      d.movedToUnitId ?? null,
      d.reworkInspectionId ?? null,
      returnId,
      d.note ?? null,
      now
    )
  );
  await c.env.DB.batch(stmts);
  return c.json({ id, code, returnId, returnCode, at: now, ...d }, 201);
});
var poDecisionSchema = external_exports.object({
  decision: external_exports.enum(["approved", "rejected"]),
  note: external_exports.string().max(600).optional()
});
storesRoutes.patch("/purchase-orders/:id/decide", async (c) => {
  const actor = c.get("auth");
  if (!["executive", "project_lead", "project_manager"].includes(actor.role)) {
    return c.json({ error: "Approval role required", code: "FORBIDDEN" }, 403);
  }
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM purchase_orders WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Purchase order not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = poDecisionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid decision", code: "VALIDATION_ERROR" }, 400);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stmts = [
    c.env.DB.prepare(
      `UPDATE purchase_orders SET status = ?, decided_by_id = ?, decided_at = ? WHERE id = ?`
    ).bind(parsed.data.decision, actor.id, now, id)
  ];
  if (existing.approval_id) {
    stmts.push(
      c.env.DB.prepare(
        `UPDATE approvals SET status = ?, decided_by_id = ?, decided_at = ?, decision_note = COALESCE(?, decision_note) WHERE id = ?`
      ).bind(parsed.data.decision, actor.id, now, parsed.data.note ?? null, String(existing.approval_id))
    );
  }
  if (parsed.data.decision === "rejected" && existing.indent_ids_json) {
    try {
      const indentIds = JSON.parse(String(existing.indent_ids_json));
      for (const indId of indentIds) {
        stmts.push(
          c.env.DB.prepare(`UPDATE indents SET status = 'pending', po_id = NULL WHERE id = ?`).bind(indId)
        );
      }
    } catch {
    }
  }
  await c.env.DB.batch(stmts);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: `po.${parsed.data.decision}`,
    entityKind: "purchase_order",
    entityId: id,
    projectId: String(existing.project_id),
    after: parsed.data,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: parsed.data.decision, decidedAt: now });
});
var reconSchema = external_exports.object({
  projectId: external_exports.string().min(1),
  contractorId: external_exports.string().min(1),
  asOf: external_exports.string().min(8),
  lines: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  status: external_exports.enum(["draft", "shared", "agreed", "disputed", "to_billing"]).default("draft"),
  note: external_exports.string().max(600).nullable().optional()
});
storesRoutes.post("/reconciliations", async (c) => {
  const actor = c.get("auth");
  if (!actor.canSeeFinance) return c.json({ error: "Finance role required", code: "FORBIDDEN" }, 403);
  const parsed = reconSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid reconciliation", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `rec-${crypto.randomUUID().slice(0, 8)}`;
  const code = generateSafeCode("REC");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const history = [{ at: now, byId: actor.id, text: d.note?.trim() || "Prepared reconciliation" }];
  await c.env.DB.prepare(
    `INSERT INTO reconciliations (id, code, project_id, contractor_id, as_of, prepared_by_id, prepared_at, lines_json, status, note, history_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    code,
    d.projectId,
    d.contractorId,
    d.asOf,
    actor.id,
    now,
    JSON.stringify(d.lines),
    d.status,
    d.note ?? null,
    JSON.stringify(history)
  ).run();
  return c.json({ id, code, preparedAt: now, ...d }, 201);
});
storesRoutes.patch("/reconciliations/:id", async (c) => {
  const actor = c.get("auth");
  if (!actor.canSeeFinance) return c.json({ error: "Finance role required", code: "FORBIDDEN" }, 403);
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM reconciliations WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Reconciliation not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const body = await c.req.json().catch(() => ({}));
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let history = [];
  try {
    history = JSON.parse(String(existing.history_json || "[]"));
  } catch {
  }
  history.push({ at: now, byId: actor.id, text: body.note?.trim() || `Moved to ${body.status || existing.status}` });
  await c.env.DB.prepare(
    `UPDATE reconciliations SET status = ?, note = ?, history_json = ? WHERE id = ?`
  ).bind(body.status || existing.status, body.note !== void 0 ? body.note : existing.note, JSON.stringify(history), id).run();
  return c.json({ ok: true, id, status: body.status || existing.status });
});

// src/routes/safety.ts
var safetyRoutes = new Hono3();
safetyRoutes.use("*", requireAuth);
var checklistItemSchema = external_exports.object({
  label: external_exports.string().min(1).max(200),
  result: external_exports.enum(["ok", "fault", "na"]).optional(),
  note: external_exports.string().max(400).optional()
});
var createSafetySchema = external_exports.object({
  projectId: external_exports.string().min(1),
  unitId: external_exports.string().nullable().optional(),
  kind: external_exports.enum(["inspection", "ptw", "toolbox_talk", "hazard_audit"]).default("inspection"),
  title: external_exports.string().min(2).max(200),
  location: external_exports.string().max(160).default(""),
  status: external_exports.enum(["open", "active", "action_required", "closed", "revoked"]).optional(),
  severity: external_exports.enum(["low", "medium", "high", "critical"]).default("medium"),
  permitType: external_exports.string().max(80).nullable().optional(),
  permitValidUntil: external_exports.string().max(40).nullable().optional(),
  attendeesCount: external_exports.number().int().min(0).max(5e3).default(0),
  checklist: external_exports.array(checklistItemSchema).default([]),
  notes: external_exports.string().max(2e3).default(""),
  photos: external_exports.array(external_exports.record(external_exports.unknown())).default([]),
  assignedToId: external_exports.string().nullable().optional(),
  raiseHazardIssue: external_exports.boolean().default(false),
  resetSafeDays: external_exports.boolean().default(false)
});
var updateSafetySchema = createSafetySchema.partial();
safetyRoutes.get("/dashboard/:projectId", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.param("projectId");
  if (!canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const [project, records, safetyIssues, safetyNcrs] = await Promise.all([
    c.env.DB.prepare(`SELECT id, name, short_name, safe_days FROM projects WHERE id = ? AND deleted_at IS NULL`).bind(projectId).first(),
    c.env.DB.prepare(
      `SELECT * FROM safety_inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 120`
    ).bind(projectId).all(),
    c.env.DB.prepare(
      `SELECT * FROM issues WHERE project_id = ? AND category = 'Safety' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 80`
    ).bind(projectId).all(),
    c.env.DB.prepare(
      `SELECT * FROM ncrs WHERE project_id = ? AND deleted_at IS NULL AND (lower(title) LIKE '%safe%' OR lower(description) LIKE '%safe%' OR severity = 'critical') ORDER BY created_at DESC LIMIT 80`
    ).bind(projectId).all()
  ]);
  const openHazards = safetyIssues.results.filter((i) => i.status !== "resolved");
  const activePtws = records.results.filter((r) => r.kind === "ptw" && r.status === "active");
  const openActions = records.results.filter((r) => r.status === "open" || r.status === "action_required");
  const toolboxTalks = records.results.filter((r) => r.kind === "toolbox_talk");
  const openNcrs = safetyNcrs.results.filter((n) => n.status !== "closed" && n.status !== "void");
  return c.json({
    projectId,
    kpis: {
      safeDays: project?.safe_days ?? 0,
      openHazards: openHazards.length,
      activePtws: activePtws.length,
      openSafetyNcrs: openNcrs.length,
      openActions: openActions.length,
      toolboxTalksCount: toolboxTalks.length
    },
    records: records.results,
    hazards: openHazards,
    ncrs: openNcrs
  });
});
safetyRoutes.get("/records", async (c) => {
  const user = c.get("auth");
  const projectId = c.req.query("projectId");
  if (projectId && !canAccessProject(user, projectId)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const rows = projectId ? await c.env.DB.prepare(
    `SELECT * FROM safety_inspections WHERE project_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 200`
  ).bind(projectId).all() : await c.env.DB.prepare(
    `SELECT * FROM safety_inspections WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 250`
  ).all();
  return c.json({
    records: rows.results.filter((r) => canAccessProject(user, String(r.project_id)))
  });
});
safetyRoutes.post("/records", async (c) => {
  const actor = c.get("auth");
  if (!canManageSafety(actor.role)) {
    return c.json({ error: "Safety, QC, PM, Project Lead, or Executive role required.", code: "FORBIDDEN" }, 403);
  }
  const parsed = createSafetySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid safety record", code: "VALIDATION_ERROR" }, 400);
  }
  const d = parsed.data;
  if (!canAccessProject(actor, d.projectId)) return c.json({ error: "Forbidden" }, 403);
  const id = `saf-${crypto.randomUUID().slice(0, 8)}`;
  const prefix = d.kind === "ptw" ? "PTW" : d.kind === "toolbox_talk" ? "TBT" : "SAF";
  const code = generateSafeCode(prefix);
  const defaultStatus = d.status || (d.kind === "ptw" ? "active" : d.kind === "toolbox_talk" ? "closed" : d.severity === "critical" || d.severity === "high" ? "action_required" : "open");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let linkedIssueId = null;
  const stmts = [];
  if (d.raiseHazardIssue || d.severity === "critical") {
    linkedIssueId = `i-${crypto.randomUUID().slice(0, 8)}`;
    const issueCode = generateSafeCode("PROB");
    const due = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO issues (id, code, title, category, description, project_id, unit_id, location, priority, owner_id, creator_id, due_date, status, is_delay_issue)
         VALUES (?, ?, ?, 'Safety', ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`
      ).bind(
        linkedIssueId,
        issueCode,
        `[${code}] ${d.title.trim()}`,
        d.notes.trim() || `Raised from safety ${d.kind.replace("_", " ")} ${code}.`,
        d.projectId,
        d.unitId ?? null,
        d.location.trim() || "Site",
        d.severity === "critical" ? "critical" : "high",
        d.assignedToId || actor.id,
        actor.id,
        due
      )
    );
  }
  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO safety_inspections (
        id, code, project_id, unit_id, kind, title, location, status, severity,
        permit_type, permit_valid_until, attendees_count, checklist_json, notes, photos_json,
        conducted_by_id, assigned_to_id, linked_issue_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      code,
      d.projectId,
      d.unitId ?? null,
      d.kind,
      d.title.trim(),
      d.location.trim(),
      defaultStatus,
      d.severity,
      d.permitType ?? null,
      d.permitValidUntil ?? null,
      d.attendeesCount,
      JSON.stringify(d.checklist),
      d.notes.trim(),
      JSON.stringify(d.photos),
      actor.id,
      d.assignedToId ?? null,
      linkedIssueId,
      now,
      now
    )
  );
  if (d.resetSafeDays) {
    stmts.push(c.env.DB.prepare(`UPDATE projects SET safe_days = 0 WHERE id = ?`).bind(d.projectId));
  }
  await c.env.DB.batch(stmts);
  await bumpSyncVersion(c.env, actor.companyId);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "safety.create",
    entityKind: "safety_inspection",
    entityId: id,
    projectId: d.projectId,
    after: { code, kind: d.kind, severity: d.severity, status: defaultStatus },
    ipHash: c.get("ipHash")
  });
  if (d.severity === "critical" || d.severity === "high" || defaultStatus === "action_required") {
    await notifyProjectRoles(c.env.DB, {
      projectId: d.projectId,
      actorId: actor.id,
      roles: ["project_manager", "project_lead", "executive", "site_engineer"],
      kind: "escalation",
      title: `Safety alert: ${code}`,
      body: `${d.title.trim()}${d.location ? ` \xB7 ${d.location.trim()}` : ""}`,
      entityKind: linkedIssueId ? "issue" : "safety_inspection",
      entityId: linkedIssueId ?? id
    });
  }
  return c.json({ id, code, status: defaultStatus, linkedIssueId, createdAt: now, ...d }, 201);
});
safetyRoutes.patch("/records/:id", async (c) => {
  const actor = c.get("auth");
  if (!canManageSafety(actor.role)) {
    return c.json({ error: "Forbidden", code: "FORBIDDEN" }, 403);
  }
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM safety_inspections WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Safety record not found", code: "NOT_FOUND" }, 404);
  if (!canAccessProject(actor, String(existing.project_id))) return c.json({ error: "Forbidden" }, 403);
  const parsed = updateSafetySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid update", code: "VALIDATION_ERROR" }, 400);
  const d = parsed.data;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  await c.env.DB.prepare(
    `UPDATE safety_inspections
     SET title = ?, location = ?, status = ?, severity = ?, permit_type = ?, permit_valid_until = ?,
         attendees_count = ?, checklist_json = ?, notes = ?, photos_json = ?, assigned_to_id = ?, updated_at = ?
     WHERE id = ?`
  ).bind(
    d.title?.trim() ?? existing.title,
    d.location?.trim() ?? existing.location,
    d.status ?? existing.status,
    d.severity ?? existing.severity,
    d.permitType !== void 0 ? d.permitType : existing.permit_type,
    d.permitValidUntil !== void 0 ? d.permitValidUntil : existing.permit_valid_until,
    d.attendeesCount ?? existing.attendees_count,
    d.checklist ? JSON.stringify(d.checklist) : existing.checklist_json,
    d.notes?.trim() ?? existing.notes,
    d.photos ? JSON.stringify(d.photos) : existing.photos_json,
    d.assignedToId !== void 0 ? d.assignedToId : existing.assigned_to_id,
    now,
    id
  ).run();
  await bumpSyncVersion(c.env, actor.companyId);
  await writeAuditLog(c.env.DB, {
    actorId: actor.id,
    action: "safety.update",
    entityKind: "safety_inspection",
    entityId: id,
    projectId: String(existing.project_id),
    after: d,
    ipHash: c.get("ipHash")
  });
  return c.json({ ok: true, id, status: d.status ?? existing.status });
});
safetyRoutes.delete("/records/:id", async (c) => {
  const actor = c.get("auth");
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(`SELECT * FROM safety_inspections WHERE id = ? AND deleted_at IS NULL`).bind(id).first();
  if (!existing) return c.json({ error: "Safety record not found", code: "NOT_FOUND" }, 404);
  if (!canDeleteRecord(actor, String(existing.conducted_by_id), String(existing.project_id))) {
    return c.json({ error: "Not allowed to delete this safety record", code: "FORBIDDEN" }, 403);
  }
  await c.env.DB.prepare(
    `UPDATE safety_inspections SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`
  ).bind(id).run();
  await bumpSyncVersion(c.env, actor.companyId);
  return c.json({ ok: true, id });
});

// src/routes/notifications.ts
var notificationsRoutes = new Hono3();
notificationsRoutes.use("*", requireAuth);
var pushTokenSchema = external_exports.object({
  platform: external_exports.enum(["android", "ios", "web"]),
  token: external_exports.string().min(10).max(512)
});
notificationsRoutes.post("/push-token", async (c) => {
  const user = c.get("auth");
  const parsed = pushTokenSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Invalid push token payload", code: "VALIDATION_ERROR" }, 400);
  }
  const id = `pt-${crypto.randomUUID().slice(0, 10)}`;
  await c.env.DB.prepare(
    `INSERT INTO push_tokens (id, user_id, platform, token)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(token) DO UPDATE SET
       user_id = excluded.user_id,
       platform = excluded.platform,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
  ).bind(id, user.id, parsed.data.platform, parsed.data.token.trim()).run();
  return c.json({ ok: true });
});
notificationsRoutes.patch("/:id/read", async (c) => {
  const user = c.get("auth");
  const id = c.req.param("id");
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).bind(id, user.id).run();
  return c.json({ ok: true, id });
});
notificationsRoutes.post("/read-all", async (c) => {
  const user = c.get("auth");
  await c.env.DB.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`).bind(user.id).run();
  return c.json({ ok: true });
});

// src/index.ts
var app = new Hono3();
var DEFAULT_ORIGINS = [
  "https://localhost",
  "http://localhost",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "capacitor://localhost",
  "ionic://localhost",
  "https://orbit-api.orbit-hallmark-prod.workers.dev",
  "https://orbit-api.orbit-prod.workers.dev",
  "https://api.orbitos.app",
  "https://app.orbitos.app"
];
app.use("*", async (c, next) => {
  const requestId = c.req.header("cf-ray") || crypto.randomUUID();
  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "127.0.0.1";
  c.set("requestId", requestId);
  c.set("ipHash", await sha256Hex(ip));
  await next();
  c.header("X-Request-Id", requestId);
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  if (!c.res.headers.has("Content-Security-Policy")) {
    c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  }
  if (c.env.APP_ENV === "production") {
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
  if (["POST", "PATCH", "PUT", "DELETE"].includes(c.req.method) && c.res.status >= 200 && c.res.status < 300 && !c.req.path.startsWith("/v1/auth/")) {
    const auth = c.get("auth");
    if (auth?.companyId) {
      await bumpSyncVersion(c.env, auth.companyId);
    }
  }
});
app.use(
  "*",
  cors({
    origin: /* @__PURE__ */ __name((origin, c) => {
      if (!origin) return "";
      const extra = String(c.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
      const allowed = /* @__PURE__ */ new Set([...DEFAULT_ORIGINS, ...extra]);
      return allowed.has(origin) ? origin : "";
    }, "origin"),
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type", "X-Orbit-Bookmark", "X-Request-Id", "Range"],
    exposeHeaders: ["X-Request-Id", "X-Orbit-Bookmark", "Content-Range", "Accept-Ranges", "ETag"],
    maxAge: 86400,
    credentials: true
  })
);
app.get(
  "/",
  (c) => c.json({
    service: "orbit-api",
    status: "ok",
    env: c.env.APP_ENV || "development",
    version: "1.1.0",
    endpoints: {
      health: "/v1/health",
      demoAccounts: "/v1/auth/demo-accounts",
      requestOtp: "POST /v1/auth/request-otp",
      verifyOtp: "POST /v1/auth/verify-otp",
      bootstrap: "GET /v1/bootstrap",
      tasks: "/v1/tasks",
      issues: "/v1/issues",
      ncrs: "/v1/ncrs",
      build: "/v1/build/*",
      stores: "/v1/stores/*",
      safety: "/v1/safety/*",
      materialPasses: "/v1/passes",
      invoices: "/v1/invoices",
      media: "/v1/media",
      chat: "/v1/chat/conversations",
      notifications: "/v1/notifications/*",
      sync: "POST /v1/sync/mutations",
      adminUsers: "/v1/admin/users"
    }
  })
);
app.route("/v1/health", healthRoutes);
app.route("/v1/auth", authRoutes);
app.route("/v1/admin", adminRoutes);
app.route("/v1/bootstrap", bootstrapRoutes);
app.route("/v1", workRoutes);
app.route("/v1/build", buildRoutes);
app.route("/v1/stores", storesRoutes);
app.route("/v1/safety", safetyRoutes);
app.route("/v1/passes", passesRoutes);
app.route("/v1/invoices", invoicesRoutes);
app.route("/v1/media", mediaRoutes);
app.route("/v1/chat", chatRoutes);
app.route("/v1/notifications", notificationsRoutes);
app.route("/v1/sync", syncRoutes);
app.notFound((c) => c.json({ error: "Endpoint not found", code: "NOT_FOUND" }, 404));
app.onError((err, c) => {
  console.error(
    JSON.stringify({
      event: "unhandled_worker_error",
      requestId: c.get("requestId"),
      path: c.req.path,
      method: c.req.method,
      error: err instanceof Error ? err.message : String(err)
    })
  );
  return c.json(
    {
      error: "Internal server error",
      code: "INTERNAL_ERROR",
      requestId: c.get("requestId")
    },
    500
  );
});
var index_default = {
  fetch: app.fetch,
  async scheduled(controller, env) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (controller.cron === "0 1 * * *") {
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM otp_challenges WHERE expires_at < ?`).bind(nowIso),
        env.DB.prepare(
          `DELETE FROM sessions WHERE (revoked_at IS NOT NULL OR expires_at < ?) AND updated_at < datetime('now', '-7 days')`
        ).bind(nowIso)
      ]);
    } else {
      const today = nowIso.slice(0, 10);
      const [overdueNcrs, openSafetyHazards] = await Promise.all([
        env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM ncrs WHERE status IN ('open', 'in_rework') AND fix_by < ? AND deleted_at IS NULL`
        ).bind(today).first(),
        env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM issues WHERE category = 'Safety' AND status != 'resolved' AND deleted_at IS NULL`
        ).first()
      ]);
      console.log(
        JSON.stringify({
          event: "orbit_daily_site_digest",
          cron: controller.cron,
          date: today,
          overdueNcrs: overdueNcrs?.cnt ?? 0,
          openSafetyHazards: openSafetyHazards?.cnt ?? 0
        })
      );
    }
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
