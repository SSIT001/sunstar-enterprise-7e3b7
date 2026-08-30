import type { Config, Context } from "@netlify/functions";
import { getUser } from "@netlify/identity";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { products } from "../../db/schema.js";

const CATEGORIES = ["IT", "Electronics", "Surveillance"];

const SEED_PRODUCTS = [
  {
    name: "Business Desktop PC",
    category: "IT",
    description: "Intel-based desktop workstation configurable for office and institutional use.",
  },
  {
    name: "Business Laptop",
    category: "IT",
    description: "Lightweight laptop suitable for office, field and administrative work.",
  },
  {
    name: "Multi-Function Printer",
    category: "Electronics",
    description: "Print, scan and copy device for office and institutional environments.",
  },
  {
    name: "UPS Power Backup",
    category: "Electronics",
    description: "Uninterruptible power supply for computers and critical office equipment.",
  },
  {
    name: "CCTV Dome Camera",
    category: "Surveillance",
    description: "Indoor/outdoor dome camera for security surveillance installations.",
  },
  {
    name: "NVR Recording System",
    category: "Surveillance",
    description: "Network video recorder for managing and storing surveillance footage.",
  },
];

async function ensureSeeded() {
  const existing = await db.select({ id: products.id }).from(products).limit(1);
  if (existing.length === 0) {
    await db.insert(products).values(SEED_PRODUCTS);
  }
}

function toNullablePrice(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const num = Number(value);
  if (Number.isNaN(num) || num < 0) return null;
  return num.toFixed(2);
}

export default async (req: Request, context: Context) => {
  const id = context.params.id ? Number(context.params.id) : undefined;

  if (req.method === "GET") {
    await ensureSeeded();

    if (id !== undefined) {
      const [product] = await db.select().from(products).where(eq(products.id, id));
      if (!product) return new Response("Not found", { status: 404 });
      return Response.json(product);
    }

    const category = new URL(req.url).searchParams.get("category");
    const rows = category
      ? await db.select().from(products).where(eq(products.category, category))
      : await db.select().from(products);
    return Response.json(rows);
  }

  // All write operations require an authenticated (Netlify Identity) admin user.
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  if (req.method === "POST") {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const category = String(body.category || "").trim();
    const description = String(body.description || "").trim();
    if (!name || !CATEGORIES.includes(category)) {
      return new Response("Missing or invalid product fields", { status: 400 });
    }
    const [created] = await db
      .insert(products)
      .values({
        name,
        category,
        description,
        price: toNullablePrice(body.price),
        imageUrl: body.imageUrl ? String(body.imageUrl).trim() : null,
      })
      .returning();
    return Response.json(created, { status: 201 });
  }

  if (id === undefined) return new Response("Missing product id", { status: 400 });

  if (req.method === "PUT") {
    const body = await req.json();
    const update: Partial<typeof products.$inferInsert> = {};
    if (body.name !== undefined) update.name = String(body.name).trim();
    if (body.category !== undefined) {
      if (!CATEGORIES.includes(body.category)) {
        return new Response("Invalid category", { status: 400 });
      }
      update.category = body.category;
    }
    if (body.description !== undefined) update.description = String(body.description).trim();
    if (body.price !== undefined) update.price = toNullablePrice(body.price);
    if (body.imageUrl !== undefined) update.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;

    const [updated] = await db.update(products).set(update).where(eq(products.id, id)).returning();
    if (!updated) return new Response("Not found", { status: 404 });
    return Response.json(updated);
  }

  if (req.method === "DELETE") {
    const [deleted] = await db.delete(products).where(eq(products.id, id)).returning();
    if (!deleted) return new Response("Not found", { status: 404 });
    return new Response(null, { status: 204 });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config: Config = {
  path: ["/api/products", "/api/products/:id"],
};
