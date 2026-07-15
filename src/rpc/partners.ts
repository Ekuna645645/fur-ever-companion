import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { getSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdmin } from "./guards";
import type { PartnerKind } from "@/lib/domain";

export type PartnerRow = {
  id: string;
  name: string;
  kind: PartnerKind;
  rating: number | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  website: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
};

const FIELDS =
  "id, name, kind, rating, phone, address, city, website, description, is_active, created_at";

/**
 * The public directory. No auth required — the landing page renders this for
 * logged-out visitors, and the "partners: anyone reads active" policy grants
 * `anon` select on active rows only. De-activating a partner in the admin panel
 * removes them from the public site immediately.
 */
export const listPartners = createServerFn({ method: "GET" }).handler(
  async (): Promise<PartnerRow[]> => {
    const supabase = getSupabaseServerClient();

    const { data, error } = await supabase
      .from("partners")
      .select(FIELDS)
      .eq("is_active", true)
      .order("name", { ascending: true });

    // The landing page must render even if the directory is unreachable — an
    // empty partner section beats a 500 on the marketing page.
    if (error) return [];
    return (data ?? []) as unknown as PartnerRow[];
  },
);

/** Admin view: includes de-activated partners. */
export const listAllPartners = createServerFn({ method: "GET" }).handler(
  async (): Promise<PartnerRow[]> => {
    const { supabase } = await requireAdmin();

    const { data, error } = await supabase
      .from("partners")
      .select(FIELDS)
      .order("is_active", { ascending: false })
      .order("name", { ascending: true });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as PartnerRow[];
  },
);

const partnerInput = z.object({
  name: z.string().min(1, "A partner needs a name."),
  kind: z.enum(["veterinarian", "salon", "trainer", "store", "other"]),
  rating: z.number().min(0).max(5).nullable().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  website: z.string().optional(),
  description: z.string().optional(),
  isActive: z.boolean(),
});

export const createPartner = createServerFn({ method: "POST" })
  .validator(partnerInput)
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase.from("partners").insert({
      name: data.name,
      kind: data.kind,
      rating: data.rating ?? null,
      phone: data.phone || null,
      address: data.address || null,
      city: data.city || null,
      website: data.website || null,
      description: data.description || null,
      is_active: data.isActive,
    });

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const updatePartner = createServerFn({ method: "POST" })
  .validator(partnerInput.extend({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase
      .from("partners")
      .update({
        name: data.name,
        kind: data.kind,
        rating: data.rating ?? null,
        phone: data.phone || null,
        address: data.address || null,
        city: data.city || null,
        website: data.website || null,
        description: data.description || null,
        is_active: data.isActive,
      })
      .eq("id", data.id);

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });

export const deletePartner = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { supabase } = await requireAdmin();

    const { error } = await supabase.from("partners").delete().eq("id", data.id);

    if (error) return { ok: false as const, message: error.message };
    return { ok: true as const };
  });
