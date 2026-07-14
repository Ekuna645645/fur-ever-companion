import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireUser } from "./guards";

export type PetRow = {
  id: string;
  name: string;
  species: string | null;
  breed: string | null;
  age_years: number | null;
  notes: string | null;
  created_at: string;
};

export const listMyPets = createServerFn({ method: "GET" }).handler(async (): Promise<PetRow[]> => {
  const { supabase, user } = await requireUser();

  const { data, error } = await supabase
    .from("pets")
    .select("id, name, species, breed, age_years, notes, created_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PetRow[];
});

export const addPet = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1, "Your pet needs a name."),
      species: z.string().optional(),
      breed: z.string().optional(),
      ageYears: z.number().int().min(0).max(59).nullable().optional(),
      notes: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { data: row, error } = await supabase
      .from("pets")
      .insert({
        owner_id: user.id,
        name: data.name,
        species: data.species || null,
        breed: data.breed || null,
        age_years: data.ageYears ?? null,
        notes: data.notes || null,
      })
      .select("id")
      .single();

    if (error) return { ok: false as const, message: error.message };

    await supabase.from("activity_events").insert({
      user_id: user.id,
      event_type: "pet_added",
      entity_type: "pet",
      entity_id: row.id,
      metadata: { name: data.name, species: data.species ?? null },
    });

    return { ok: true as const, id: row.id as string };
  });

export const removePet = createServerFn({ method: "POST" })
  .validator(z.object({ petId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase, user } = await requireUser();

    const { error } = await supabase.from("pets").delete().eq("id", data.petId);

    if (error) return { ok: false as const, message: error.message };

    await supabase.from("activity_events").insert({
      user_id: user.id,
      event_type: "pet_removed",
      entity_type: "pet",
      entity_id: data.petId,
      metadata: {},
    });

    return { ok: true as const };
  });
