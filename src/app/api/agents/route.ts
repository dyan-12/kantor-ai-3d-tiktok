import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  listAgents,
  resetAllAgentsToIdle,
  updateAgentState,
} from "@/db/repository";
import type {
  AgentAccessory,
  AgentGender,
  AgentHairStyle,
  AgentStatus,
} from "@/types/agency";

const VALID_STATUSES: AgentStatus[] = [
  "IDLE",
  "WORKING",
  "WAITING_APPROVAL",
  "DONE",
];
const VALID_GENDERS: AgentGender[] = ["male", "female"];
const VALID_HAIR: AgentHairStyle[] = [
  "short",
  "ponytail",
  "long",
  "hijab",
  "bun",
];
const VALID_ACCESSORIES: AgentAccessory[] = ["none", "headset", "cap"];

export async function GET() {
  try {
    const agents = await listAgents();
    return NextResponse.json({ agents });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar agen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json()) as {
      action?: string;
      id?: string;
      status?: AgentStatus;
      name?: string;
      gender?: AgentGender;
      hairStyle?: AgentHairStyle;
      hasGlasses?: boolean;
      hasIdCard?: boolean;
      accessory?: AgentAccessory;
      shirtColor?: string;
    };

    if (body.action === "reset_all") {
      const agents = await resetAllAgentsToIdle();
      return NextResponse.json({ agents });
    }

    if (!body.id) {
      return NextResponse.json(
        { error: "ID karyawan wajib diisi." },
        { status: 400 }
      );
    }

    const patch: Parameters<typeof updateAgentState>[1] = {};

    if (body.status) {
      if (!VALID_STATUSES.includes(body.status)) {
        return NextResponse.json(
          { error: "Status agen tidak valid." },
          { status: 400 }
        );
      }
      patch.status = body.status;
    }

    if (typeof body.name === "string" && body.name.trim().length >= 2) {
      patch.name = body.name.trim().slice(0, 32);
    }

    if (body.gender && VALID_GENDERS.includes(body.gender)) {
      patch.gender = body.gender;
    }

    if (body.hairStyle && VALID_HAIR.includes(body.hairStyle)) {
      patch.hairStyle = body.hairStyle;
    }

    if (typeof body.hasGlasses === "boolean") {
      patch.hasGlasses = body.hasGlasses;
    }

    if (typeof body.hasIdCard === "boolean") {
      patch.hasIdCard = body.hasIdCard;
    }

    if (body.accessory && VALID_ACCESSORIES.includes(body.accessory)) {
      patch.accessory = body.accessory;
    }

    if (
      typeof body.shirtColor === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(body.shirtColor.trim())
    ) {
      patch.shirtColor = body.shirtColor.trim();
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: "Tidak ada perubahan karakter yang valid." },
        { status: 400 }
      );
    }

    const updated = await updateAgentState(body.id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Karyawan tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ agent: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui karyawan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
