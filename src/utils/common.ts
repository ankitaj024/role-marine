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

export const getSectionPrefix = (index: number): string => {
  let letter = '';
  let temp = index;
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
};
