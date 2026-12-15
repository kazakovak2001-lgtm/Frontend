/**
 * ProductPlan (product-plan.v1) as returned by the backend
 * `/projects/:id/product-plan` routes. Mirrors the backend document shape.
 *
 * The plan is a planning document. Sections and stages describe what the team
 * of agents will produce; nothing here claims that a stage has executed.
 */

export const PRODUCT_PLAN_SCHEMA_VERSION = "product-plan.v1" as const;

export type ProductPlanSectionStatus = "needs_input" | "draft";

export interface ProductPlanSection {
  key: string;
  stage: string;
  status: ProductPlanSectionStatus;
  missingFields: string[];
}

export interface ProductPlanDocument {
  schemaVersion: typeof PRODUCT_PLAN_SCHEMA_VERSION;
  gameName: string;
  stageOrder: string[];
  sections: ProductPlanSection[];
  openQuestions: string[];
  approvalRequiredFor: string;
}

export interface ProductPlanRecord {
  projectId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  plan: ProductPlanDocument;
}

export interface ProductPlanConceptInput {
  name: string;
  genre?: string;
  description?: string;
  targetAudience?: string;
  coreLoop?: string;
  mechanics?: string[];
  environment?: string;
}
