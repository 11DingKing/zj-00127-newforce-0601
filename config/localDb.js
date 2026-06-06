const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "..", "data", "db.json");

const DEFAULT_DATA = {
  Company: [],
  Requirement: [],
  CollaborationOrder: [],
  CollaborationIntent: [],
  CollaborationEvaluation: [],
  PerformanceAnomaly: [],
  CompanyCredit: [],
};

let dbCache = null;
let saveTimeout = null;
const schemas = {};
const models = {};

function loadDb() {
  if (dbCache) return dbCache;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, "utf-8");
      dbCache = JSON.parse(raw);
      for (const key of Object.keys(DEFAULT_DATA)) {
        if (!dbCache[key]) dbCache[key] = [];
      }
    } else {
      dbCache = JSON.parse(JSON.stringify(DEFAULT_DATA));
      saveDbSync();
    }
  } catch (err) {
    console.error("Failed to load DB:", err.message);
    dbCache = JSON.parse(JSON.stringify(DEFAULT_DATA));
  }
  return dbCache;
}

function saveDbSync() {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(dbCache, null, 2), "utf-8");
}

function saveDb() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    try {
      saveDbSync();
    } catch (err) {
      console.error("Failed to save DB:", err.message);
    }
  }, 50);
}

function genId() {
  return (
    Math.random().toString(16).slice(2, 14) +
    Math.random().toString(16).slice(2, 14)
  );
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function matchQuery(doc, query) {
  if (!query || Object.keys(query).length === 0) return true;
  for (const [key, val] of Object.entries(query)) {
    if (key === "$or") {
      if (!Array.isArray(val) || !val.some((sub) => matchQuery(doc, sub)))
        return false;
      continue;
    }
    if (key === "$and") {
      if (!Array.isArray(val) || !val.every((sub) => matchQuery(doc, sub)))
        return false;
      continue;
    }
    if (key.includes(".")) {
      const parts = key.split(".");
      const walk = (obj, idx) => {
        if (idx >= parts.length) return obj === val;
        if (obj === undefined || obj === null) return false;
        const part = parts[idx];
        if (Array.isArray(obj)) {
          const rest = parts.slice(idx).join(".");
          return obj.some((item) => {
            if (typeof item === "object" && item !== null) {
              return matchQuery(item, { [rest]: val });
            }
            return item === val;
          });
        }
        if (typeof obj === "object" && obj !== null) {
          return walk(obj[part], idx + 1);
        }
        return false;
      };
      if (!walk(doc, 0)) return false;
      continue;
    }
    const docVal = doc[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      if ("$in" in val) {
        const arr = Array.isArray(docVal) ? docVal : [docVal];
        if (!arr.some((v) => val.$in.includes(v))) return false;
      } else if ("$ne" in val) {
        if (docVal === val.$ne) return false;
      } else if ("$gte" in val) {
        if (!(docVal >= val.$gte)) return false;
      } else if ("$lte" in val) {
        if (!(docVal <= val.$lte)) return false;
      } else if ("$gt" in val) {
        if (!(docVal > val.$gt)) return false;
      } else if ("$lt" in val) {
        if (!(docVal < val.$lt)) return false;
      } else if ("$nin" in val) {
        if (val.$nin.includes(docVal)) return false;
      } else if ("$exists" in val) {
        const exists = key in doc && doc[key] !== undefined;
        if (exists !== val.$exists) return false;
      } else if (val.$regex) {
        const re = new RegExp(val.$regex, val.$options || "");
        if (!re.test(String(docVal || ""))) return false;
      }
    } else if (Array.isArray(val)) {
      if (
        !Array.isArray(docVal) ||
        JSON.stringify(docVal) !== JSON.stringify(val)
      )
        return false;
    } else {
      if (docVal !== val) return false;
    }
  }
  return true;
}

function applyUpdates(doc, updates) {
  const result = deepClone(doc);
  for (const [op, fields] of Object.entries(updates)) {
    if (op === "$set") {
      for (const [k, v] of Object.entries(fields)) result[k] = deepClone(v);
    } else if (op === "$inc") {
      for (const [k, v] of Object.entries(fields))
        result[k] = (result[k] || 0) + v;
    } else if (op === "$push") {
      for (const [k, v] of Object.entries(fields)) {
        if (!Array.isArray(result[k])) result[k] = [];
        result[k].push(deepClone(v));
      }
    } else if (op === "$pull") {
      for (const [k, v] of Object.entries(fields)) {
        if (Array.isArray(result[k])) {
          result[k] = result[k].filter((item) => !matchQuery(item, v));
        }
      }
    } else if (op === "$addToSet") {
      for (const [k, v] of Object.entries(fields)) {
        if (!Array.isArray(result[k])) result[k] = [];
        const str = JSON.stringify(v);
        if (!result[k].some((i) => JSON.stringify(i) === str)) {
          result[k].push(deepClone(v));
        }
      }
    }
  }
  return result;
}

function populateDocs(docs, pathField, select, level = 0) {
  if (level > 3) return docs;
  if (!pathField) return docs;
  const paths = Array.isArray(pathField) ? pathField : [pathField];
  const result = Array.isArray(docs)
    ? docs.map((d) => deepClone(d))
    : deepClone(docs);

  const applySingle = (doc, p, sel) => {
    if (!p) return doc;
    if (typeof p === "object") {
      const sub = applySingle(doc, p.path, sel);
      if (p.populate && sub[p.path]) {
        const populated = populateDocs(
          sub[p.path],
          p.populate.path,
          p.populate.select,
          level + 1,
        );
        sub[p.path] = populated;
      }
      return sub;
    }
    const idVal = doc[p];
    if (!idVal) return doc;
    const refModel = findRefModel(p);
    if (!refModel) return doc;
    const refData = loadDb()[refModel.modelName];
    if (!refData) return doc;
    const findSync = (id) => {
      const found = refData.find((d) => String(d._id) === String(id));
      return found ? wrapDoc(refModel.modelName, found) : null;
    };
    const found = Array.isArray(idVal)
      ? idVal.map((id) => findSync(id)).filter(Boolean)
      : findSync(idVal);
    if (found && sel) {
      if (Array.isArray(found)) {
        doc[p] = found.map((f) => pickFields(f, sel));
      } else {
        doc[p] = pickFields(found, sel);
      }
    } else {
      doc[p] = found;
    }
    return doc;
  };

  const pickFields = (obj, sel) => {
    if (!sel) return obj;
    if (typeof sel === "string") sel = sel.split(/\s+/).filter(Boolean);
    const picked = { _id: obj._id };
    if (Array.isArray(sel)) {
      for (const f of sel) picked[f] = obj[f];
    }
    return picked;
  };

  if (Array.isArray(result)) {
    return result.map((d) => {
      let out = d;
      for (const p of paths) out = applySingle(out, p, select);
      return out;
    });
  } else {
    let out = result;
    for (const p of paths) out = applySingle(out, p, select);
    return out;
  }
}

function findRefModel(fieldName) {
  const mapping = {
    companyId: "Company",
    fromCompanyId: "Company",
    toCompanyId: "Company",
    buyerCompanyId: "Company",
    supplierCompanyId: "Company",
    evaluatedCompanyId: "Company",
    evaluatorCompanyId: "Company",
    requirementId: "Requirement",
    intentId: "CollaborationIntent",
    orderId: "CollaborationOrder",
    matchedOrders: "CollaborationOrder",
  };
  const name = mapping[fieldName];
  return name ? models[name] : null;
}

function registerSchema(name, schema) {
  schemas[name] = schema;
}

function wrapDoc(modelName, rawDoc) {
  const doc = { ...rawDoc };
  doc._doc = rawDoc;
  doc.save = async function () {
    const all = loadDb()[modelName];
    const idx = all.findIndex((d) => String(d._id) === String(this._id));
    this.updatedAt = new Date().toISOString();
    const toSave = {};
    for (const k of Object.keys(this)) {
      if (!k.startsWith("_") || k === "_id") toSave[k] = this[k];
    }
    if (idx === -1) {
      if (!toSave.createdAt) toSave.createdAt = this.updatedAt;
      all.push(toSave);
    } else {
      all[idx] = toSave;
    }
    saveDb();
    return this;
  };
  doc.toObject = function () {
    const out = {};
    for (const k of Object.keys(this)) {
      if (!k.startsWith("_") || k === "_id") out[k] = this[k];
    }
    if (schemas[modelName] && schemas[modelName].virtuals) {
      for (const [vname, getter] of Object.entries(
        schemas[modelName].virtuals,
      )) {
        Object.defineProperty(out, vname, {
          get: getter.bind(this),
          enumerable: true,
          configurable: true,
        });
      }
    }
    return out;
  };
  doc.toJSON = doc.toObject;
  if (schemas[modelName] && schemas[modelName].virtuals) {
    for (const [vname, getter] of Object.entries(schemas[modelName].virtuals)) {
      Object.defineProperty(doc, vname, {
        get: getter.bind(doc),
        enumerable: true,
        configurable: true,
      });
    }
  }
  return doc;
}

function createModel(name, schema) {
  registerSchema(name, schema);

  const collection = () => loadDb()[name];

  const find = (query = {}, projection) => {
    const all = collection();
    let filtered = all.filter((doc) => matchQuery(doc, query));
    let result = filtered.map((d) => wrapDoc(name, d));
    const chain = {
      populate(path, select) {
        result = populateDocs(result, path, select);
        return chain;
      },
      skip(n) {
        result = result.slice(n);
        return chain;
      },
      limit(n) {
        result = result.slice(0, n);
        return chain;
      },
      sort(sortObj) {
        if (sortObj) {
          const entries = Object.entries(sortObj);
          result.sort((a, b) => {
            for (const [k, dir] of entries) {
              const av = a[k],
                bv = b[k];
              if (av === bv) continue;
              if (av === undefined) return 1;
              if (bv === undefined) return -1;
              return (av > bv ? 1 : -1) * (dir > 0 ? 1 : -1);
            }
            return 0;
          });
        }
        return chain;
      },
      then(resolve) {
        return Promise.resolve(result).then(resolve);
      },
      catch(reject) {
        return Promise.resolve(result).catch(reject);
      },
      [Symbol.asyncIterator]() {
        let i = 0;
        return {
          next: () =>
            Promise.resolve(
              i < result.length
                ? { value: result[i++], done: false }
                : { done: true },
            ),
        };
      },
      exec() {
        return Promise.resolve(result);
      },
      lean() {
        return chain;
      },
    };
    chain.__proto__ = Promise.prototype;
    return chain;
  };

  const findOne = async (query = {}) => {
    const all = collection();
    const doc = all.find((d) => matchQuery(d, query));
    return doc ? wrapDoc(name, doc) : null;
  };

  const findById = async (id) => {
    const all = collection();
    const doc = all.find((d) => String(d._id) === String(id));
    return doc ? wrapDoc(name, doc) : null;
  };

  const findByIdAndUpdate = async (id, updateData, options = {}) => {
    const all = collection();
    const idx = all.findIndex((d) => String(d._id) === String(id));
    if (idx === -1) return null;

    let updated;
    if (updateData && Object.keys(updateData).some((k) => k.startsWith("$"))) {
      updated = applyUpdates(all[idx], updateData);
    } else {
      updated = { ...all[idx], ...deepClone(updateData) };
    }
    updated.updatedAt = new Date().toISOString();
    all[idx] = updated;
    saveDb();
    return options.new ? wrapDoc(name, updated) : wrapDoc(name, all[idx]);
  };

  const findOneAndUpdate = async (query, updateData, options = {}) => {
    const all = collection();
    const idx = all.findIndex((d) => matchQuery(d, query));
    if (idx === -1) return null;
    let updated;
    if (updateData && Object.keys(updateData).some((k) => k.startsWith("$"))) {
      updated = applyUpdates(all[idx], updateData);
    } else {
      updated = { ...all[idx], ...deepClone(updateData) };
    }
    updated.updatedAt = new Date().toISOString();
    all[idx] = updated;
    saveDb();
    return options.new ? wrapDoc(name, updated) : wrapDoc(name, all[idx]);
  };

  const countDocuments = async (query = {}) => {
    return collection().filter((d) => matchQuery(d, query)).length;
  };

  const insertMany = async (docs) => {
    const all = collection();
    const now = new Date().toISOString();
    const created = docs.map((d) => {
      const doc = deepClone(d);
      if (!doc._id) doc._id = genId();
      if (!doc.createdAt) doc.createdAt = now;
      if (!doc.updatedAt) doc.updatedAt = now;
      if (schemas[name] && schemas[name].defaults) {
        for (const [k, v] of Object.entries(schemas[name].defaults)) {
          if (doc[k] === undefined)
            doc[k] = typeof v === "function" ? v() : deepClone(v);
        }
      }
      all.push(doc);
      return doc;
    });
    saveDb();
    return created.map((d) => wrapDoc(name, d));
  };

  const deleteMany = async (query = {}) => {
    const all = collection();
    const before = all.length;
    loadDb()[name] = all.filter((d) => !matchQuery(d, query));
    saveDb();
    return { deletedCount: before - loadDb()[name].length };
  };

  const aggregate = async (pipeline) => {
    let data = collection().map((d) => deepClone(d));
    for (const stage of pipeline) {
      if (stage.$match) {
        data = data.filter((d) => matchQuery(d, stage.$match));
      } else if (stage.$group) {
        const groups = new Map();
        const getId = (d, idExpr) => {
          if (idExpr === null || idExpr === undefined) return "__all__";
          if (typeof idExpr === "string" && idExpr.startsWith("$")) {
            return d[idExpr.slice(1)];
          }
          if (typeof idExpr === "object") {
            const key = {};
            for (const [k, v] of Object.entries(idExpr)) {
              key[k] =
                typeof v === "string" && v.startsWith("$") ? d[v.slice(1)] : v;
            }
            return JSON.stringify(key);
          }
          return idExpr;
        };
        for (const d of data) {
          const gid = getId(d, stage.$group._id);
          if (!groups.has(gid))
            groups.set(gid, {
              _id: stage.$group._id
                ? typeof stage.$group._id === "object"
                  ? {}
                  : gid
                : null,
              __raw: d,
            });
          const g = groups.get(gid);
          for (const [field, expr] of Object.entries(stage.$group)) {
            if (field === "_id") {
              if (typeof expr === "object") {
                for (const [k, v] of Object.entries(expr)) {
                  g._id[k] =
                    typeof v === "string" && v.startsWith("$")
                      ? d[v.slice(1)]
                      : v;
                }
              }
              continue;
            }
            if (expr.$sum) {
              if (typeof expr.$sum === "number") {
                g[field] = (g[field] || 0) + expr.$sum;
              } else if (
                typeof expr.$sum === "string" &&
                expr.$sum.startsWith("$")
              ) {
                const val = d[expr.$sum.slice(1)];
                g[field] =
                  (g[field] || 0) + (typeof val === "number" ? val : 0);
              }
            } else if (expr.$avg) {
              if (typeof expr.$avg === "string" && expr.$avg.startsWith("$")) {
                const val = d[expr.$avg.slice(1)];
                if (typeof val === "number") {
                  g.__sum = (g.__sum || 0) + val;
                  g.__count = (g.__count || 0) + 1;
                  g[field] = g.__sum / g.__count;
                }
              }
            } else if (expr.$first) {
              if (g[field] === undefined) {
                g[field] =
                  typeof expr.$first === "string" && expr.$first.startsWith("$")
                    ? d[expr.$first.slice(1)]
                    : expr.$first;
              }
            } else if (expr.$last) {
              g[field] =
                typeof expr.$last === "string" && expr.$last.startsWith("$")
                  ? d[expr.$last.slice(1)]
                  : expr.$last;
            } else if (expr.$push) {
              if (!g[field]) g[field] = [];
              const v =
                typeof expr.$push === "string" && expr.$push.startsWith("$")
                  ? d[expr.$push.slice(1)]
                  : expr.$push;
              g[field].push(v);
            } else if (expr.$max) {
              if (typeof expr.$max === "string" && expr.$max.startsWith("$")) {
                const val = d[expr.$max.slice(1)];
                if (g[field] === undefined || val > g[field]) g[field] = val;
              }
            } else if (expr.$min) {
              if (typeof expr.$min === "string" && expr.$min.startsWith("$")) {
                const val = d[expr.$min.slice(1)];
                if (g[field] === undefined || val < g[field]) g[field] = val;
              }
            }
          }
        }
        data = Array.from(groups.values()).map((g) => {
          const clean = {};
          for (const [k, v] of Object.entries(g)) {
            if (!k.startsWith("__")) clean[k] = v;
          }
          return clean;
        });
      } else if (stage.$sort) {
        const entries = Object.entries(stage.$sort);
        data.sort((a, b) => {
          for (const [k, dir] of entries) {
            let av = a[k],
              bv = b[k];
            if (k.includes(".")) {
              const parts = k.split(".");
              ((av = a), (bv = b));
              for (const p of parts) {
                av = av ? av[p] : undefined;
                bv = bv ? bv[p] : undefined;
              }
            }
            if (av === bv) continue;
            if (av === undefined) return 1;
            if (bv === undefined) return -1;
            return (av > bv ? 1 : -1) * (dir > 0 ? 1 : -1);
          }
          return 0;
        });
      } else if (stage.$unwind) {
        const path = stage.$unwind.path || stage.$unwind;
        const field = path.replace(/^\$/, "");
        const unwound = [];
        for (const d of data) {
          const arr = d[field];
          if (Array.isArray(arr) && arr.length > 0) {
            for (const item of arr) unwound.push({ ...d, [field]: item });
          } else {
            unwound.push(d);
          }
        }
        data = unwound;
      } else if (stage.$project) {
        data = data.map((d) => {
          const out = {};
          for (const [k, v] of Object.entries(stage.$project)) {
            if (v === 1 || v === true) {
              if (k === "_id" || d[k] !== undefined) out[k] = d[k];
            } else if (v === 0 || v === false) {
              continue;
            } else if (typeof v === "string" && v.startsWith("$")) {
              out[k] = d[v.slice(1)];
            } else if (typeof v === "object" && v.$year) {
              const dt = new Date(d[v.$year.slice(1)]);
              out[k] = dt.getFullYear();
            } else if (typeof v === "object" && v.$month) {
              const dt = new Date(d[v.$month.slice(1)]);
              out[k] = dt.getMonth() + 1;
            } else if (typeof v === "object" && v.$cond) {
              const { if: cond, then: thenVal, else: elseVal } = v.$cond;
              let condResult = false;
              if (cond && cond.$eq) {
                const [a, b] = cond.$eq;
                const av =
                  typeof a === "string" && a.startsWith("$")
                    ? d[a.slice(1)]
                    : a;
                const bv =
                  typeof b === "string" && b.startsWith("$")
                    ? d[b.slice(1)]
                    : b;
                condResult = av === bv;
              }
              out[k] = condResult ? thenVal : elseVal;
            }
          }
          if (stage.$project._id !== 0 && d._id !== undefined) out._id = d._id;
          return out;
        });
      } else if (stage.$limit) {
        data = data.slice(0, stage.$limit);
      } else if (stage.$skip) {
        data = data.slice(stage.$skip);
      } else if (stage.$lookup) {
        const { from, localField, foreignField, as } = stage.$lookup;
        const fromModel = models[from];
        if (fromModel) {
          const fromDocs = await fromModel.find({});
          data = data.map((d) => {
            const matches = fromDocs.filter(
              (f) => String(f[foreignField]) === String(d[localField]),
            );
            return { ...d, [as]: matches };
          });
        }
      }
    }
    return data;
  };

  const modelConstructor = function (data) {
    const now = new Date().toISOString();
    const doc = { ...deepClone(data) };
    if (!doc._id) doc._id = genId();
    if (!doc.createdAt) doc.createdAt = now;
    if (!doc.updatedAt) doc.updatedAt = now;
    if (schemas[name] && schemas[name].defaults) {
      for (const [k, v] of Object.entries(schemas[name].defaults)) {
        if (doc[k] === undefined)
          doc[k] = typeof v === "function" ? v() : deepClone(v);
      }
    }
    if (schemas[name] && schemas[name].pres && schemas[name].pres.save) {
      for (const fn of schemas[name].pres.save) fn.call(doc, (n) => n && n());
    }
    return wrapDoc(name, doc);
  };

  modelConstructor.find = find;
  modelConstructor.findOne = findOne;
  modelConstructor.findById = findById;
  modelConstructor.findByIdAndUpdate = findByIdAndUpdate;
  modelConstructor.findOneAndUpdate = findOneAndUpdate;
  modelConstructor.countDocuments = countDocuments;
  modelConstructor.insertMany = insertMany;
  modelConstructor.deleteMany = deleteMany;
  modelConstructor.aggregate = aggregate;
  modelConstructor.Schema = class {};
  modelConstructor.model = createModel;
  modelConstructor.Types = { ObjectId: { toString: () => "" } };

  models[name] = modelConstructor;
  modelConstructor.modelName = name;
  return modelConstructor;
}

function connectDB() {
  loadDb();
  console.log("Local JSON Database connected (data/db.json)");
  return Promise.resolve();
}

module.exports = {
  connectDB,
  createModel,
  loadDb,
  saveDb,
  saveDbSync,
  genId,
  Schema: function (definition, options) {
    const schema = {
      fields: definition,
      options: options || {},
      virtuals: {},
      defaults: {},
      pres: {},
      index: () => {},
    };
    for (const [k, v] of Object.entries(definition)) {
      if (v && v.default !== undefined) schema.defaults[k] = v.default;
    }
    if (options && options.timestamps) {
      schema.defaults.createdAt = () => new Date().toISOString();
      schema.defaults.updatedAt = () => new Date().toISOString();
    }
    schema.virtual = function (name) {
      return {
        get: function (fn) {
          schema.virtuals[name] = fn;
        },
      };
    };
    schema.pre = function (hook, fn) {
      if (!schema.pres[hook]) schema.pres[hook] = [];
      schema.pres[hook].push(fn);
    };
    return schema;
  },
  Types: {
    ObjectId: {
      ref: () => {},
      toString: () => "",
    },
  },
};
