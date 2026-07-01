import { Test, TestingModule } from '@nestjs/testing';
import { TemplateImportService } from './template-import.service';
import { PrismaService } from '../../prisma/prisma.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { TemplateStatus, QuestionResponseType, DefectSeverity, InspectionType } from '@prisma/client';
import {
  companyIdRequiredToImport,
} from '../../utils/constant';
import * as XLSX from 'xlsx';

describe('TemplateImportService', () => {
  let service: TemplateImportService;
  let prismaService: PrismaService;

  const mockUser = {
    id: 'user-1',
    companyId: 'company-1',
    role: { name: 'SUPER-ADMIN' },
    userType: 'admin' as const,
  };

  const mockTx = {
    inspectionTemplate: {
      create: jest.fn(),
    },
    templateSection: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    templateSubsection: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    templateQuestion: {
      count: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      createMany: jest.fn(),
    },
    templateSubSubsection: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    const mockPrisma = {
      withRLS: jest.fn().mockImplementation((user, callback) => callback(mockTx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TemplateImportService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<TemplateImportService>(TemplateImportService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const createMockWorkbookBuffer = (
    mainData: any[][],
    questions: any[][],
    sheetNames = ['MAIN_DATA', 'QUESTIONS'],
  ): Buffer => {
    const wb = XLSX.utils.book_new();
    if (sheetNames.includes('MAIN_DATA')) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mainData), 'MAIN_DATA');
    }
    if (sheetNames.includes('QUESTIONS')) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(questions), 'QUESTIONS');
    }
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  };

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should throw HTTP exception if companyId is missing', async () => {
    await expect(
      service.importFromXlsx(mockUser, '', Buffer.from([])),
    ).rejects.toThrow(new HttpException(companyIdRequiredToImport, HttpStatus.BAD_REQUEST));
  });

  it('should throw HTTP exception if required sheet is missing', async () => {
    const buffer = createMockWorkbookBuffer([['Field', 'Value']], [], ['MAIN_DATA']);

    await expect(
      service.importFromXlsx(mockUser, 'company-1', buffer),
    ).rejects.toThrow(HttpException);
  });

  it('should successfully parse templates and dynamically create new template, sections, subsections, and sub-subsections', async () => {
    mockTx.inspectionTemplate.create.mockResolvedValue({
      id: 'template-new-uuid',
      name: 'New Test Template',
      status: TemplateStatus.DRAFT,
      applicableTypes: [],
    });

    // Mock section/subsection/sub-subsection existence
    mockTx.templateSection.findFirst.mockResolvedValue(null);
    mockTx.templateSection.create.mockResolvedValue({ id: 'sec-id-1', code: 'MAI001', title: 'Main Engines' });
    mockTx.templateSubsection.findFirst.mockResolvedValue(null);
    mockTx.templateSubsection.create.mockResolvedValue({ id: 'sub-id-1', code: 'MAI001-SUB001', title: 'Crankcase' });
    mockTx.templateSubSubsection.create.mockResolvedValue({ id: 'subsub-id-1', title: 'Bearing Cover' });

    // Mock question count & existences
    mockTx.templateQuestion.count.mockResolvedValue(0);
    mockTx.templateQuestion.findFirst.mockResolvedValue(null);
    mockTx.templateQuestion.create.mockResolvedValue({ id: 'q-id-1' });

    const mainData = [
      ['Field', 'Value', 'Notes'],
      ['Inspection_template_name', 'New Test Template', 'Notes'],
      ['Inspection_description', 'Modernized test inspection', 'Notes'],
      ['Inspection_type', 'EXTERNAL', 'Notes'],
      ['Inspection_category', 'TECHNICAL', 'Notes'],
      ['Template_version_number', '2.0', 'Notes'],
      ['Vessel_types', 'OSV, Harbour', 'Notes'],
      ['Applicable_vessel_types_harbour', 'Tug,Pilot boat', 'Notes'],
      ['Applicable_vessel_types_OSV', 'AHTSV,PSV', 'Notes'],
      ['Applicable_vessel_types_JUB', 'Accommodation,Drilling', 'Notes'],
    ];

    const questions = [
      ['Question_code', 'Section_name', 'Subsection_name', 'Sub-subsection_name', 'Question_text', 'Guidance_note', 'Response_type', 'Question_is_mandatory', 'Default_severity_if_fail', 'Evidence_required_if_fail', 'Applicable_vessel_types', 'Sort_order'],
      ['Auto', 'Main Engines', 'Crankcase', 'Bearing Cover', 'Is the crankcase clean?', 'Check carefully', 'OK_NOTOK', 'Yes', 'High', 'Yes', 'PSV,AHTS', '1'],
    ];

    const buffer = createMockWorkbookBuffer(mainData, questions);

    const result = await service.importFromXlsx(mockUser, 'company-1', buffer);

    expect(result).toEqual({
      templateId: 'template-new-uuid',
      sectionsCreated: 1,
      questionsCreated: 1,
      warnings: [],
    });

    expect(mockTx.inspectionTemplate.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'New Test Template',
        description: 'Modernized test inspection',
        inspectionType: InspectionType.EXTERNAL,
        category: 'TECHNICAL',
        version: '2.0',
        applicableTypes: ['OSV', 'Harbour'],
        Applicable_vessel_types_harbour: ['Tug', 'Pilot boat'],
        Applicable_vessel_types_OSV: ['AHTSV', 'PSV'],
        Applicable_vessel_types_JUB: ['Accommodation', 'Drilling'],
      }),
    });

    expect(mockTx.templateSection.create).toHaveBeenCalledWith({
      data: {
        templateId: 'template-new-uuid',
        code: 'MAI001',
        title: 'Main Engines',
        sortOrder: 0,
      },
    });

    expect(mockTx.templateSubsection.create).toHaveBeenCalledWith({
      data: {
        sectionId: 'sec-id-1',
        code: 'MAI001-SUB001',
        title: 'Crankcase',
        sortOrder: 0,
      },
    });

    expect(mockTx.templateSubSubsection.create).toHaveBeenCalledWith({
      data: {
        subsectionId: 'sub-id-1',
        title: 'Bearing Cover',
        sortOrder: 0,
      },
    });

    expect(mockTx.templateQuestion.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          templateId: 'template-new-uuid',
          sectionId: 'sec-id-1',
          subsectionId: 'sub-id-1',
          subSubsectionId: 'subsub-id-1',
          code: 'A001',
          text: 'Is the crankcase clean?',
          guidanceNote: 'Check carefully',
          responseType: QuestionResponseType.OK_NOTOK,
          defaultSeverity: DefectSeverity.HIGH,
          isMandatory: true,
          requiresEvidenceIfFail: true,
          applicableVesselTypes: ['PSV', 'AHTS'],
          defaultDept: null,
          sortOrder: 1,
          isActive: true,
        }),
      ],
    });
  });
});
