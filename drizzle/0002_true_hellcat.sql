CREATE TABLE "item_container_loot" (
	"container_item_id" integer NOT NULL,
	"contained_item_id" integer NOT NULL,
	"drop_rate" numeric(10, 8) NOT NULL,
	"min_qty" integer DEFAULT 1 NOT NULL,
	"max_qty" integer DEFAULT 1 NOT NULL,
	"avg_qty" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"confidence_tier" "confidence_tier" DEFAULT 'ESTIMATED' NOT NULL,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_container_loot_container_item_id_contained_item_id_pk" PRIMARY KEY("container_item_id","contained_item_id")
);
--> statement-breakpoint
CREATE TABLE "world_object_loot" (
	"object_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"drop_rate" numeric(10, 8) NOT NULL,
	"min_qty" integer DEFAULT 1 NOT NULL,
	"max_qty" integer DEFAULT 1 NOT NULL,
	"avg_qty" numeric(8, 4) DEFAULT '1.0000' NOT NULL,
	"confidence_tier" "confidence_tier" DEFAULT 'ESTIMATED' NOT NULL,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_object_loot_object_id_item_id_pk" PRIMARY KEY("object_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "world_objects" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"object_kind" text DEFAULT 'object' NOT NULL,
	"source" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "item_container_loot" ADD CONSTRAINT "item_container_loot_container_item_id_items_id_fk" FOREIGN KEY ("container_item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_container_loot" ADD CONSTRAINT "item_container_loot_contained_item_id_items_id_fk" FOREIGN KEY ("contained_item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_object_loot" ADD CONSTRAINT "world_object_loot_object_id_world_objects_id_fk" FOREIGN KEY ("object_id") REFERENCES "public"."world_objects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_object_loot" ADD CONSTRAINT "world_object_loot_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_container_contained_idx" ON "item_container_loot" USING btree ("contained_item_id");--> statement-breakpoint
CREATE INDEX "world_object_loot_item_idx" ON "world_object_loot" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "world_objects_name_idx" ON "world_objects" USING btree ("name");