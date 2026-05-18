//common
export const internalServerError = 'Internal server error';
export const pleaseProvideValidId = 'Please provide valid id';
export const inActiveAccount = 'Inactive account , please contact admin';
export const pleaseProvideValidToken = 'Please provide valid token';
//roles
export const pleaseProvideRequireFields = 'Please provide required fields';
export const roleAlreadyExists = 'Role already exists';
export const roleNotFound = 'Role not found';
export const roleUpdatedSuccessfully = 'Role updated successfully';
export const roleDeletedSuccessfully = 'Role deleted successfully';
export const roleCreatedSuccessfully = 'Role created successfully';
export const rolefoundSuccessfully = 'Role found successfully';
//users
export const userAlreadyExists = 'User already exists';
export const deletedUserFound =
  'A user with this email already exists but was previously deleted. Do you want to restore this user?';
export const userNotFound = 'User not found';
export const userUpdatedSuccessfully = 'User updated successfully';
export const userDeletedSuccessfully = 'User deleted successfully';
export const userCreatedSuccessfully = 'User created successfully';
export const userfoundSuccessfully = 'User found successfully';
export const invalidEmail = 'Please provide valid email';
export const userNotFoundWithId =
  'User not found with user id provided in created by field';
export const userNotFoundWithIdAssign =
  'User not found with user id provided in assigned to field';
//auth
export const loginSuccessful = 'Login successful';
export const invalidCredentials = 'Invalid email or password';
export const invalidCurrentPassword = 'Invalid current password';
export const userNotFoundForLogin = 'User not found';
export const passwordUpdateSuccess = 'Password updated successfully';
export const otpExpired = 'OTP has expired. Please request a new one.';
//superadmin
export const superAdminAlreadyExists = 'Super admin already exists';
export const superAdminNotFound = 'Super admin not found';
export const superAdminUpdatedSuccessfully = 'Super admin updated successfully';
export const superAdminDeletedSuccessfully = 'Super admin deleted successfully';
export const superAdminCreatedSuccessfully = 'Super admin created successfully';
export const superAdminfoundSuccessfully = 'Super admin found successfully';
//company
export const companyAlreadyExists = 'Company already exists';
export const companyNotFound = 'Company not found';
export const companyUpdatedSuccessfully = 'Company updated successfully';
export const companyDeletedSuccessfully = 'Company deleted successfully';
export const companyCreatedSuccessfully = 'Company created successfully';
export const companyfoundSuccessfully = 'Company found successfully';
export const companyNotFoundWithId =
  'Company not found with company id provided';
//vessels
export const vesselAlreadyExists = 'Vessel already exists';
export const vesselNotFound = 'Vessel not found';
export const vesselUpdatedSuccessfully = 'Vessel updated successfully';
export const vesselDeletedSuccessfully = 'Vessel deleted successfully';
export const vesselCreatedSuccessfully = 'Vessel created successfully';
export const vesselfoundSuccessfully = 'Vessel found successfully';
export const vesselNotFoundWithId = 'Vessel not found with vessel id provided';

//auth-password
export const otpSent = 'OTP send successfully';
export const otpInvalid = 'Invalid OTP';
export const passwordResetSuccess = 'Password reset successfully';
export const passwordResetNoReset =
  'No password reset initiated. Please request forgot password again.';
export const passwordResetPasswordNotMatch =
  'Password and Confirm Password do not match.';
//defects
export const defectAlreadyExists = 'Defect already exists';
export const defectNotFound = 'Defect not found';
export const defectUpdatedSuccessfully = 'Defect updated successfully';
export const defectDeletedSuccessfully = 'Defect deleted successfully';
export const defectCreatedSuccessfully = 'Defect created successfully';
export const defectfoundSuccessfully = 'Defect found successfully';
//defectComments
export const defectCommentAlreadyExists = 'Defect comment already exists';
export const defectCommentNotFound = 'Defect comment not found';
export const defectCommentUpdatedSuccessfully =
  'Defect comment updated successfully';
export const defectCommentDeletedSuccessfully =
  'Defect comment deleted successfully';
export const defectCommentCreatedSuccessfully =
  'Defect comment created successfully';
export const defectCommentfoundSuccessfully =
  'Defect comment found successfully';
//defectAttachments
export const defectAttachmentAlreadyExists = 'Defect attachment already exists';
export const defectAttachmentNotFound = 'Defect attachment not found';
export const defectAttachmentUpdatedSuccessfully =
  'Defect attachment updated successfully';
export const defectAttachmentDeletedSuccessfully =
  'Defect attachment deleted successfully';
export const defectAttachmentCreatedSuccessfully =
  'Defect attachment created successfully';
export const defectAttachmentfoundSuccessfully =
  'Defect attachment found successfully';
export const pleaseProvideValidCompanyId = 'Please provide valid company id';
//charterers
export const chartererAlreadyExists = 'Charterer already exists';
export const chartererNotFound = 'Charterer not found';
export const chartererUpdatedSuccessfully = 'Charterer updated successfully';
export const chartererDeletedSuccessfully = 'Charterer deleted successfully';
export const chartererCreatedSuccessfully = 'Charterer created successfully';
export const chartererfoundSuccessfully = 'Charterer found successfully';

//tags
export const tagAlreadyExists = 'Tag already exists';
export const tagNotFound = 'Tag not found';
export const tagUpdatedSuccessfully = 'Tag updated successfully';
export const tagDeletedSuccessfully = 'Tag deleted successfully';
export const tagCreatedSuccessfully = 'Tag created successfully';
export const tagFoundSuccessfully = 'Tag found successfully';
export const tagColorAlreadyExists =
  'Tag color already exists for this company';

//fleets
export const fleetAlreadyExists = 'Fleet already exists';
export const fleetNotFound = 'Fleet not found';
export const fleetUpdatedSuccessfully = 'Fleet updated successfully';
export const fleetDeletedSuccessfully = 'Fleet deleted successfully';
export const fleetCreatedSuccessfully = 'Fleet created successfully';
export const fleetFoundSuccessfully = 'Fleet found successfully';
export const fleetHasRelations =
  'Fleet cannot be deleted as it is associated with existing vessels';
//auth-errors
export const companyIdRequired = 'Company ID is required to access';
export const companyInactive = 'Company is inactive, please contact admin';
export const vesselInactive =
  'Your assigned vessel is no longer active. Please contact your administrator.';
export const userNotAuthenticated = 'User not authenticated';
export const updateOwnAttachmentOnly =
  'You can only update your own attachments';
export const deleteOwnAttachmentOnly =
  'You can only delete your own attachments';
export const updateOwnCommentOnly = 'You can only update your own comments';
export const deleteOwnCommentOnly = 'You can only delete your own comments';
export const onlySuperintendentCanBeAssigned =
  'Only user with superintendent role can be assigned to a defect';
