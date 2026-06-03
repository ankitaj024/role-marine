import { ROLES } from './roles.constant';

export const response = (status: number, message: string, data: any) => {
  return {
    status,
    message,
    data,
  };
};

export const errorResponse = (status: number, message: string) => {
  return {
    status,
    message,
  };
};

export const extractCompanyId = (req: any): string | undefined => {
  let companyId = req.user?.companyId;
  const roleName = req.user?.role?.name || req.user?.role;
  if (!companyId && roleName === ROLES.SUPER_ADMIN) {
    companyId = (req.query?.companyId || req.body?.companyId) as string;
  }
  return companyId;
};

export const cleanDefectNumber = (defectNumber: string): string => {
  if (!defectNumber) return defectNumber;
  const parts = defectNumber.split('-');
  if (parts.length === 5) {
    return parts.slice(0, 4).join('-');
  }
  return defectNumber;
};

