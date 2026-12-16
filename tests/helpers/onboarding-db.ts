import type { Db } from "mongodb";
export function onboardingDb() {
  const tables = new Map<string, Record<string, any>[]>();
  const match = (row: Record<string, any>, query: Record<string, any>) =>
    Object.entries(query).every(([k, v]) => {
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("$gt" in v) return row[k] > v.$gt;
        if ("$lt" in v) return row[k] < v.$lt;
        if ("$ne" in v) return row[k] !== v.$ne;
      }
      return row[k] === v;
    });
  const db = {
    collection: (name: string) => {
      const rows = tables.get(name) || [];
      tables.set(name, rows);
      const update = (row: Record<string, any>, value: Record<string, any>) => {
        Object.assign(row, value.$set);
        for (const [key, amount] of Object.entries(value.$inc || {}))
          row[key] = (row[key] || 0) + Number(amount);
      };
      return {
        createIndex: async () => {},
        insertOne: async (row: Record<string, any>) => {
          if (
            name === "xOnboardingClaims" &&
            rows.some((r) => r.accountId === row.accountId)
          )
            throw { code: 11000 };
          rows.push({ ...row });
        },
        findOneAndUpdate: async (
          query: Record<string, any>,
          value: Record<string, any>,
        ) => {
          const row = rows.find((r) => match(r, query));
          if (!row) return null;
          update(row, value);
          return { ...row };
        },
        updateOne: async (
          query: Record<string, any>,
          value: Record<string, any>,
          options?: { upsert: boolean },
        ) => {
          let row = rows.find((r) => match(r, query));
          if (!row && options?.upsert) {
            row = { ...query, ...value.$setOnInsert };
            rows.push(row!);
          }
          if (row) update(row, value);
        },
        deleteOne: async (query: Record<string, any>) => {
          const index = rows.findIndex((r) => match(r, query));
          if (index >= 0) rows.splice(index, 1);
        },
      };
    },
  };
  return { db: db as unknown as Db, tables };
}
