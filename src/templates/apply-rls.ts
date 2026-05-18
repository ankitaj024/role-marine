import { PrismaClient } from '@prisma/client';

async function main() {
  const prisma = new PrismaClient();
  try {
    console.log('Connecting to database...');
    await prisma.$connect();
    
    console.log('Executing template tables RLS policies on the remote database...');
    
    await prisma.$executeRawUnsafe(`
      -- 1. Enable RLS
      ALTER TABLE public."inspectionTemplate"   ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public."templateSection"      ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public."templateSubsection"   ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public."templateQuestion"     ENABLE ROW LEVEL SECURITY;

      -- 2. Drop old policies if exist
      DROP POLICY IF EXISTS rls_inspection_template   ON public."inspectionTemplate";
      DROP POLICY IF EXISTS rls_template_section      ON public."templateSection";
      DROP POLICY IF EXISTS rls_template_subsection   ON public."templateSubsection";
      DROP POLICY IF EXISTS rls_template_question     ON public."templateQuestion";

      -- 3. Create policies
      CREATE POLICY rls_inspection_template ON public."inspectionTemplate"
        FOR ALL
        USING (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
        )
        WITH CHECK (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR "companyId" = COALESCE(current_setting('app.current_company_id', true), '')
        );

      CREATE POLICY rls_template_section ON public."templateSection"
        FOR ALL
        USING (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."inspectionTemplate" t
            WHERE t.id = "templateId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        )
        WITH CHECK (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."inspectionTemplate" t
            WHERE t.id = "templateId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        );

      CREATE POLICY rls_template_subsection ON public."templateSubsection"
        FOR ALL
        USING (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."templateSection" s
            JOIN public."inspectionTemplate" t ON s."templateId" = t.id
            WHERE s.id = "sectionId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        )
        WITH CHECK (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."templateSection" s
            JOIN public."inspectionTemplate" t ON s."templateId" = t.id
            WHERE s.id = "sectionId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        );

      CREATE POLICY rls_template_question ON public."templateQuestion"
        FOR ALL
        USING (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."templateSection" s
            JOIN public."inspectionTemplate" t ON s."templateId" = t.id
            WHERE s.id = "sectionId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        )
        WITH CHECK (
          COALESCE(current_setting('app.current_role', true), '') = 'SUPER-ADMIN'
          OR EXISTS (
            SELECT 1 FROM public."templateSection" s
            JOIN public."inspectionTemplate" t ON s."templateId" = t.id
            WHERE s.id = "sectionId"
            AND t."companyId" = COALESCE(current_setting('app.current_company_id', true), '')
          )
        );
    `);
    
    console.log('RLS policies for new template tables applied successfully! 🎉');
  } catch (error) {
    console.error('Error applying RLS policies:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
