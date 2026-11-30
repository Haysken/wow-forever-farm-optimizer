ALTER TABLE "creatures" ADD COLUMN "spawn_count" integer;--> statement-breakpoint
ALTER TABLE "creatures" ADD COLUMN "respawn_secs_min" integer;--> statement-breakpoint
ALTER TABLE "creatures" ADD COLUMN "respawn_secs_max" integer;--> statement-breakpoint
ALTER TABLE "world_objects" ADD COLUMN "spawn_count" integer;--> statement-breakpoint
ALTER TABLE "world_objects" ADD COLUMN "respawn_secs_min" integer;--> statement-breakpoint
ALTER TABLE "world_objects" ADD COLUMN "respawn_secs_max" integer;