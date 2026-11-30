export const SUPPORTED_FIELD_TYPES: readonly string[];

export interface ValidationErrorItem {
  field: string;
  label?: string;
  message: string;
}

export function validateComplianceDraft(input: {
  responseType: string;
  naReason?: string | null;
  actionPlan?: string | null;
  targetDate?: string | null;
  fieldResponses?: Record<string, any>;
  fieldsSchema?: Array<{
    key: string;
    label: string;
    type: string;
    required?: boolean;
    options?: string[];
  }>;
}): ValidationErrorItem[];
