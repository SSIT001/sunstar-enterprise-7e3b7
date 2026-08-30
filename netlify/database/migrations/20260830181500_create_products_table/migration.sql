CREATE TABLE "products" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price" numeric(10,2),
	"image_url" text,
	"created_at" timestamp DEFAULT now()
);
