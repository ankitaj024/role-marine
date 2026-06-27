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

// reminder module success and error messages
export const reminderCreatedSuccessfully = 'Reminder schedule created successfully';
export const reminderSchedulesRetrievedSuccessfully = 'Reminder schedules retrieved successfully';
export const reminderScheduleRetrievedSuccessfully = 'Reminder schedule retrieved successfully';
export const reminderScheduleNotFound = 'Reminder schedule not found';
export const reminderScheduleUpdatedSuccessfully = 'Reminder schedule updated successfully';
export const reminderScheduleDeletedSuccessfully = 'Reminder schedule deleted successfully';

// template module error messages
export const templateNotFound = 'Template not found';
export const questionNotFound = 'Question not found';
export const sectionNotFound = 'Section not found';
export const subsectionNotFound = 'Subsection not found';
export const subSubsectionNotFound = 'Sub-subsection not found';
export const sourceTemplateNotFound = 'Source template not found';
export const companyIdRequiredToImport = 'Company ID is required to import template';
export const cannotImportArchived = 'Cannot import into an archived template';
export const invalidOrCorruptXlsx = 'Invalid or corrupt XLSX file';
export const xlsxHasNoSheets = 'XLSX has no sheets';
export const xlsxHasNoDataRows = 'XLSX has no data rows';

// password messages
export const passwordCannotBeUpdated = "Password can't update";

// roles guard messages
export const userRoleMissing = 'User role missing';
export const accessDeniedForRole = 'Access denied for your role';

// impersonation messages
export const impersonationNotAllowed = 'Impersonate you are not allowed to execute this work';

// jwt messages
export const invalidToken = 'Invalid token';

// spreadsheet / csv messages
export const pleaseUploadSpreadsheetFile = 'Please upload a spreadsheet file';
export const onlyExcelSpreadsheetAccepted = 'Only Excel spreadsheet files (.xlsx, .xls) are accepted';
export const onlyCsvOrExcelAccepted = 'Only CSV or Excel files are accepted';
export const pleaseProvideFile = 'Please provide a file';

// dynamic message helpers
export const duplicateDefectMessage = (no: string) => `Duplicate defect detected. Similar to defect no - ${no}.`;
export const vesselNotFoundWithName = (name: string) => `Vessel not found with name: ${name}`;
export const fleetNotFoundWithName = (name: string) => `Fleet not found with name: ${name}`;
export const vesselNotFoundWithIdOrName = (val: string) => `Vessel not found with ID or name: ${val}`;
export const fleetNotFoundWithIdOrName = (val: string) => `Fleet not found with ID or name: ${val}`;
export const defectAlreadyExistsWithTitle = (title: string) => `Defect with title "${title}" on this date already exists for this vessel`;
export const questionCodeAlreadyExists = (code: string) => `Question with code "${code}" already exists in this section`;
export const questionCodeAlreadyUsed = (code: string) => `Another question already uses code "${code}" in this section`;
export const sectionCodeAlreadyExists = (code: string) => `Section with code "${code}" already exists in this template`;
export const sectionCodeAlreadyUsed = (code: string) => `Another section already uses code "${code}" in this template`;
export const subsectionCodeAlreadyExists = (code: string) => `Subsection with code "${code}" already exists in this section`;
export const subsectionCodeAlreadyUsed = (code: string) => `Another subsection already uses code "${code}" in this section`;

// defect module specific messages
export const roleNotAuthorizedToAdvanceDefect = 'Your role is not authorized to advance defect status';
export const defectsImportedSuccessfully = 'Defects imported successfully';
export const filterMetadataRetrievedSuccessfully = 'Filter metadata retrieved successfully';

// vessel module messages
export const vesselStatsRetrievedSuccessfully = 'Vessel stats retrieved successfully';

// superadmin stats messages
export const dashboardStatsRetrievedSuccessfully = 'Dashboard statistics retrieved successfully';
export const companyBreakdownRetrievedSuccessfully = 'Company breakdown retrieved successfully';

// user stats messages
export const notificationPreferencesUpdatedSuccessfully = 'Notification preferences updated successfully';
export const dataExportGeneratedSuccessfully = 'Data export generated successfully';
export const userPersonalDataErasedSuccessfully = 'User personal data erased and account anonymized successfully';

// template module exception & success messages
export const insufficientPermissionsToManageTemplates = 'Insufficient permissions to manage templates';
export const companyIdRequiredToCreateTemplate = 'Company ID is required to create a template';
export const companyIdRequiredToAccessTemplates = 'Company ID is required to access templates';
export const templateAlreadyPublished = 'Template is already published';
export const cannotPublishArchivedTemplate = 'Cannot publish an archived template';
export const templateMustHaveSectionBeforePublishing = 'Template must have at least one section before publishing';
export const cannotModifyArchivedTemplate = 'Cannot modify an archived template';
export const cannotModifyQuestionsOfArchivedTemplate = 'Cannot modify questions of an archived template';
export const sectionNotFoundInTemplate = 'Section not found in this template';
export const subsectionNotFoundInSection = 'Subsection not found in this section';
export const parentSectionNotFoundInTemplate = 'Parent section not found in this template';
export const canOnlyCreateDraftFromPublished = 'Can only create a draft from a published template';

export const templatesRetrievedSuccessfully = 'Templates retrieved successfully';
export const templateCreatedSuccessfully = 'Template created successfully';
export const templateRetrievedSuccessfully = 'Template retrieved successfully';
export const templatePublishedSuccessfully = 'Template published successfully';
export const templateArchivedSuccessfully = 'Template archived successfully';
export const templateClonedSuccessfully = 'Template cloned successfully';
export const templateUpdatedSuccessfully = 'Template updated successfully';
export const questionAddedSuccessfully = 'Question added successfully';
export const questionUpdatedSuccessfully = 'Question updated successfully';
export const questionDeactivatedSuccessfully = 'Question deactivated successfully';
export const sectionCreatedSuccessfully = 'Section created successfully';
export const sectionUpdatedSuccessfully = 'Section updated successfully';
export const sectionDeletedSuccessfully = 'Section deleted successfully';
export const subsectionCreatedSuccessfully = 'Subsection created successfully';
export const subsectionUpdatedSuccessfully = 'Subsection updated successfully';
export const subsectionDeletedSuccessfully = 'Subsection deleted successfully';
export const subSubsectionCreatedSuccessfully = 'Sub-subsection created successfully';
export const subSubsectionUpdatedSuccessfully = 'Sub-subsection updated successfully';
export const subSubsectionDeletedSuccessfully = 'Sub-subsection deleted successfully';
export const returnedExistingDraftVersion = 'Returned existing draft version';
export const draftVersionCreatedSuccessfully = 'Draft version created successfully';
export const templateVersionHistoryRetrievedSuccessfully = 'Template version history retrieved successfully';

// vessel assignments
export const vesselAssignmentAlreadyExists = 'Vessel assignment already exists';
export const vesselAssignmentNotFound = 'Vessel assignment not found';
export const vesselAssignmentUpdatedSuccessfully = 'Vessel assignment updated successfully';
export const vesselAssignmentDeletedSuccessfully = 'Vessel assignment deleted successfully';
export const vesselAssignmentCreatedSuccessfully = 'Vessel assignment created successfully';
export const vesselAssignmentFoundSuccessfully = 'Vessel assignment found successfully';

