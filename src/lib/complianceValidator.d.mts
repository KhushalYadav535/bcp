export declare const SUPPORTED_FIELD_TYPES: readonly [
  'PHOTO',
  'DOCUMENT',
  'YES_NO',
  'NUMBER',
  'TEXT',
  'TEXTAREA',
  'DATE',
  'TIME',
  'DATETIME',
  'DROPDOWN',
  'RADIO',
  'MULTISELECT',
  'CHECKLIST',
  'EMAIL',
  'PHONE',
  'URL',
  'CURRENCY',
  'PERCENTAGE',
  'RATING',
];

export interface ValidationIssue {
  field: string;
  label?: string;
  message: string;
}

export interface SchemaFieldDef {
  key: string;
  label: string;
  labelHi?: string;
  type: (typeof SUPPORTED_FIELD_TYPES)[number] | string;
  required?: boolean;
  options?: string[];
  helpText?: string;
  allowDocumentPicker?: boolean;
}

export function validateComplianceDraft(input: {
  responseType: string;
  naReason?: string | null;
  actionPlan?: string | null;
  targetDate?: string | null;
  fieldResponses?: Record<string, unknown>;
  fieldsSchema?: SchemaFieldDef[];
}): ValidationIssue[];
