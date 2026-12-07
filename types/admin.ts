export const statuses = ["new","under_review","awaiting_measurements","awaiting_supplier","partner_assigned","quotation_prepared","quotation_sent","accepted","completed","closed","contacted","awaiting_photos","survey_booked","quote_preparing","quote_sent","won","lost"] as const;
export const priorities = ["low","normal","high","urgent"] as const;
export type EnquiryStatus = typeof statuses[number];
export type EnquiryPriority = typeof priorities[number];
export type PhotoRecord = { path: string; fileName: string; contentType: string; size: number };
export type TrackfitEnquiry = {
  id:string; reference_number:string; created_at:string; updated_at:string; postcode:string; property_type:string; track_type:string;
  track_quantity:string; full_name:string; email:string; phone:string; preferred_contact:string; customer_notes:string|null;
  photo_paths:PhotoRecord[]; source:string; utm_source:string|null; utm_medium:string|null; utm_campaign:string|null; landing_page:string|null;
  status:EnquiryStatus; priority:EnquiryPriority; internal_notes:string|null; quoted_amount:number|null; survey_appointment:string|null;
  installation_appointment:string|null; last_contacted_at:string|null; assigned_to:string|null;
  country_code?:string|null; city?:string|null; company_name?:string|null; source_tool?:string|null;
  customer_type?:string|null; service_requested?:string|null; consent_at?:string|null; structured_plan?:unknown;
  regional_partner?:string|null; mail_status?:string|null; internal_mail_id?:string|null; acknowledgement_mail_id?:string|null;
};
export type Activity = { id:string; created_at:string; activity_type:string; description:string; changes:Record<string,unknown> };
