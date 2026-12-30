export type OfficerRoleName = 'officer' | 'region_admin' | 'danton' | 'super_admin';

export interface OfficerRoleItem {
  role: OfficerRoleName;
  region_id: string | null;
  region_code: string | null;
  region_name: string | null;
}

export interface AdminAreaRef {
  id: string;
  code: string;
  name: string;
}

export interface OfficerProfile {
  officer_id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  roles: OfficerRoleItem[];
  team: 'A' | 'B' | 'C' | 'none' | null;
  team_effective_from: string | null;
  region: AdminAreaRef | null;
  district: AdminAreaRef | null;
  subdistrict: AdminAreaRef | null;
}
