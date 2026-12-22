import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type {
  AgentAccessory,
  AgentActivity,
  AgentGender,
  AgentHairStyle,
  AgentStatus,
  GeminiAnalysisPayload,
  ProjectStatus,
} from "@/types/agency";

export const agents = pgTable("agents", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  division: text("division").notNull().default("Produksi"),
  floor: integer("floor").notNull(),
  room: text("room").notNull().default("Ruang Produksi"),
  status: text("status").$type<AgentStatus>().notNull().default("IDLE"),
  activity: text("activity").$type<AgentActivity>().notNull().default("Istirahat"),
  currentTask: text("current_task")
    .notNull()
    .default("Siap menerima instruksi proyek baru"),
  gender: text("gender").$type<AgentGender>().notNull().default("male"),
  hairStyle: text("hair_style").$type<AgentHairStyle>().notNull().default("short"),
  hasGlasses: boolean("has_glasses").notNull().default(false),
  hasIdCard: boolean("has_id_card").notNull().default(true),
  accessory: text("accessory").$type<AgentAccessory>().notNull().default("none"),
  shirtColor: text("shirt_color").notNull().default("#334155"),
  systemPrompt: text("system_prompt").notNull(),
});

export const videoProjects = pgTable("video_projects", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  rawVideoUrl: text("raw_video_url").notNull().default(""),
  editedVideoUrl: text("edited_video_url"),
  geminiAnalysis: jsonb("gemini_analysis").$type<GeminiAnalysisPayload | null>(),
  caption: text("caption").notNull().default(""),
  hashtags: text("hashtags").notNull().default(""),
  status: text("status").$type<ProjectStatus>().notNull().default("ANALYZING"),
  revisionNotes: text("revision_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const officeMemos = pgTable("office_memos", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => videoProjects.id, { onDelete: "cascade" }),
  fromAgent: text("from_agent").notNull(),
  toAgent: text("to_agent").notNull(),
  message: text("message").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const authAccounts = pgTable("auth_accounts", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  passwordHash: text("password_hash").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
