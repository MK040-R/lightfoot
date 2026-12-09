-- Equipment catalogue (Settings > Equipment): optional count per ticked item.
-- Existing rows keep their keys: the 18 keys saved before the catalogue are still catalogue
-- item keys (dumbbell, barbell, rack, bench, cable, box, ...), so nothing is renamed. Their
-- quantity starts empty, which the screen shows as "ticked, no count".
ALTER TABLE "gym_equipment" ADD COLUMN "quantity" INTEGER;
ALTER TABLE "gym_equipment" ADD CONSTRAINT "gym_equipment_quantity_range" CHECK ("quantity" IS NULL OR ("quantity" BETWEEN 1 AND 999));
