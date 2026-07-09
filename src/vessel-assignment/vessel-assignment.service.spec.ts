import { Test, TestingModule } from '@nestjs/testing';
import { VesselAssignmentService } from './vessel-assignment.service';
import { PrismaService } from '../prisma/prisma.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import { BulkReassignDto } from './dto/bulk-reassign.dto';

describe('VesselAssignmentService', () => {
  let service: VesselAssignmentService;
  let prismaService: PrismaService;

  const mockUser = {
    id: 'user-id-123',
    companyId: 'company-id-123',
    role: { name: 'SUPER-ADMIN' },
    userType: 'admin' as const,
  };

  const mockTx = {
    fleet: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    vessel: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    vesselAssignment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    vesselAssignmentHistory: {
      createMany: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  beforeEach(async () => {
    const mockPrisma = {
      withRLS: jest.fn().mockImplementation((user, callback) => callback(mockTx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VesselAssignmentService,
        {
          provide: PrismaService,
          useValue: mockPrisma,
        },
      ],
    }).compile();

    service = module.get<VesselAssignmentService>(VesselAssignmentService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('bulkReassign', () => {
    it('should bulk reassign fleet manager and log history', async () => {
      const dto: BulkReassignDto = {
        fleetId: 'fleet-uuid',
        roleToReassign: 'Fleet Manager',
        replaceUserId: 'old-fm-uuid',
        withUserId: 'new-fm-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Promotion',
        notes: 'Change of lead',
      };

      mockTx.fleet.findFirst.mockResolvedValue({
        id: 'fleet-uuid',
        fleetManagerId: 'old-fm-uuid',
      });
      mockTx.vessel.findMany.mockResolvedValue([
        { id: 'vessel-1', fleetId: 'fleet-uuid' },
        { id: 'vessel-2', fleetId: 'fleet-uuid' },
      ]);
      mockTx.vesselAssignment.findFirst.mockResolvedValueOnce({
        id: 'assign-1',
        vesselId: 'vessel-1',
        fleetManagerId: 'old-fm-uuid',
      }).mockResolvedValueOnce({
        id: 'assign-2',
        vesselId: 'vessel-2',
        fleetManagerId: 'old-fm-uuid',
      });

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.fleet.findFirst).toHaveBeenCalled();
      expect(mockTx.fleet.update).toHaveBeenCalledWith({
        where: { id: 'fleet-uuid' },
        data: { fleetManagerId: 'new-fm-uuid' },
      });
      expect(mockTx.vesselAssignmentHistory.createMany).toHaveBeenCalledWith({
        data: [
          {
            assignmentId: 'assign-1',
            vesselId: 'vessel-1',
            companyId: 'company-id-123',
            roleName: 'Fleet Manager',
            oldUserId: 'old-fm-uuid',
            newUserId: 'new-fm-uuid',
            changedById: 'user-id-123',
            effectiveFrom: new Date(dto.effectiveFrom),
            reasonForChange: 'Promotion',
            notes: 'Change of lead',
          },
          {
            assignmentId: 'assign-2',
            vesselId: 'vessel-2',
            companyId: 'company-id-123',
            roleName: 'Fleet Manager',
            oldUserId: 'old-fm-uuid',
            newUserId: 'new-fm-uuid',
            changedById: 'user-id-123',
            effectiveFrom: new Date(dto.effectiveFrom),
            reasonForChange: 'Promotion',
            notes: 'Change of lead',
          },
        ],
      });
      expect(result).toEqual({
        status: HttpStatus.OK,
        message: 'Successfully reassigned Fleet Manager for the fleet and updated history for 2 vessels.',
        data: {
          success: true,
          affectedVesselCount: 2,
        },
      });
    });

    it('should bulk reassign fleet manager by vesselId and log history', async () => {
      const dto: BulkReassignDto = {
        vesselId: 'vessel-1',
        roleToReassign: 'Fleet Manager',
        replaceUserId: 'old-fm-uuid',
        withUserId: 'new-fm-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Promotion',
        notes: 'Change of lead',
      };

      mockTx.vessel.findMany
        .mockResolvedValueOnce([
          { id: 'vessel-1', fleetId: 'fleet-uuid' },
        ])
        .mockResolvedValueOnce([
          { id: 'vessel-1', fleetId: 'fleet-uuid' },
          { id: 'vessel-2', fleetId: 'fleet-uuid' },
        ]);
      mockTx.fleet.findFirst.mockResolvedValue({
        id: 'fleet-uuid',
        fleetManagerId: 'old-fm-uuid',
      });
      mockTx.vesselAssignment.findFirst.mockResolvedValueOnce({
        id: 'assign-1',
        vesselId: 'vessel-1',
      }).mockResolvedValueOnce({
        id: 'assign-2',
        vesselId: 'vessel-2',
      });

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.vessel.findMany).toHaveBeenCalled();
      expect(mockTx.fleet.findFirst).toHaveBeenCalled();
      expect(mockTx.fleet.update).toHaveBeenCalledWith({
        where: { id: 'fleet-uuid' },
        data: { fleetManagerId: 'new-fm-uuid' },
      });
      expect(result.status).toEqual(HttpStatus.OK);
    });

    it('should bulk reassign technical superintendent role and log history', async () => {
      const dto: BulkReassignDto = {
        fleetId: 'fleet-uuid',
        roleToReassign: 'Technical Superintendent',
        replaceUserId: 'old-ts-uuid',
        withUserId: 'new-ts-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Reassignment',
      };

      mockTx.fleet.findFirst.mockResolvedValue({ id: 'fleet-uuid' });
      mockTx.vesselAssignment.findMany.mockResolvedValue([
        { id: 'assign-1', vesselId: 'vessel-1', techSupId: 'old-ts-uuid' },
      ]);

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.vesselAssignment.update).toHaveBeenCalledWith({
        where: { id: 'assign-1' },
        data: {
          techSupId: 'new-ts-uuid',
          responsibility: 'INCOMPLETE',
          effectiveFrom: new Date(dto.effectiveFrom),
          reasonForChange: 'Reassignment',
          notes: null,
        },
      });
      expect(mockTx.vessel.update).toHaveBeenCalledWith({
        where: { id: 'vessel-1' },
        data: { assignedToId: 'new-ts-uuid' },
      });
      expect(mockTx.vesselAssignmentHistory.createMany).toHaveBeenCalledWith({
        data: [
          {
            assignmentId: 'assign-1',
            vesselId: 'vessel-1',
            companyId: 'company-id-123',
            roleName: 'Technical Superintendent',
            oldUserId: 'old-ts-uuid',
            newUserId: 'new-ts-uuid',
            changedById: 'user-id-123',
            effectiveFrom: new Date(dto.effectiveFrom),
            reasonForChange: 'Reassignment',
            notes: null,
          },
        ],
      });
      expect(result).toEqual({
        status: HttpStatus.OK,
        message: 'Successfully reassigned role Technical Superintendent for 1 vessels in the fleet.',
        data: {
          success: true,
          affectedVesselCount: 1,
        },
      });
    });

    it('should bulk reassign fleet manager by vesselIds array and log history', async () => {
      const dto: BulkReassignDto = {
        vesselIds: ['vessel-1', 'vessel-2'],
        roleToReassign: 'Fleet Manager',
        replaceUserId: 'old-fm-uuid',
        withUserId: 'new-fm-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Promotion',
        notes: 'Change of lead',
      };

      mockTx.vessel.findMany.mockResolvedValue([
        { id: 'vessel-1', fleetId: 'fleet-uuid' },
        { id: 'vessel-2', fleetId: 'fleet-uuid' },
      ]);
      mockTx.fleet.findFirst.mockResolvedValue({
        id: 'fleet-uuid',
        fleetManagerId: 'old-fm-uuid',
      });
      mockTx.vesselAssignment.findFirst.mockResolvedValueOnce({
        id: 'assign-1',
        vesselId: 'vessel-1',
      }).mockResolvedValueOnce({
        id: 'assign-2',
        vesselId: 'vessel-2',
      });

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.vessel.findMany).toHaveBeenCalled();
      expect(mockTx.fleet.findFirst).toHaveBeenCalled();
      expect(mockTx.fleet.update).toHaveBeenCalledWith({
        where: { id: 'fleet-uuid' },
        data: { fleetManagerId: 'new-fm-uuid' },
      });
      expect(result.status).toEqual(HttpStatus.OK);
      expect((result as any).data.affectedVesselCount).toEqual(2);
    });

    it('should bulk reassign technical superintendent role by vesselIds array and log history', async () => {
      const dto: BulkReassignDto = {
        vesselIds: ['vessel-1'],
        roleToReassign: 'Technical Superintendent',
        replaceUserId: 'old-ts-uuid',
        withUserId: 'new-ts-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Reassignment',
      };

      mockTx.vessel.findMany.mockResolvedValue([
        { id: 'vessel-1', fleetId: 'fleet-uuid' },
      ]);
      mockTx.fleet.findFirst.mockResolvedValue({ id: 'fleet-uuid' });
      mockTx.vesselAssignment.findMany.mockResolvedValue([
        { id: 'assign-1', vesselId: 'vessel-1', techSupId: 'old-ts-uuid' },
      ]);

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.vesselAssignment.update).toHaveBeenCalledWith({
        where: { id: 'assign-1' },
        data: {
          techSupId: 'new-ts-uuid',
          responsibility: 'INCOMPLETE',
          effectiveFrom: new Date(dto.effectiveFrom),
          reasonForChange: 'Reassignment',
          notes: null,
        },
      });
      expect(mockTx.vessel.update).toHaveBeenCalledWith({
        where: { id: 'vessel-1' },
        data: { assignedToId: 'new-ts-uuid' },
      });
      expect(result.status).toEqual(HttpStatus.OK);
      expect((result as any).data.affectedVesselCount).toEqual(1);
    });

    it('should bulk reassign master role by vesselIds array and log history', async () => {
      const dto: BulkReassignDto = {
        vesselIds: ['vessel-1'],
        roleToReassign: 'Master',
        replaceUserId: 'old-master-uuid',
        withUserId: 'new-master-uuid',
        effectiveFrom: '2026-06-09T00:00:00.000Z',
        reasonForChange: 'Reassignment',
      };

      mockTx.vessel.findMany.mockResolvedValue([
        { id: 'vessel-1', fleetId: 'fleet-uuid' },
      ]);
      mockTx.fleet.findFirst.mockResolvedValue({ id: 'fleet-uuid' });
      mockTx.vesselAssignment.findMany.mockResolvedValue([
        { id: 'assign-1', vesselId: 'vessel-1', masterId: 'old-master-uuid' },
      ]);

      const result = await service.bulkReassign(mockUser, 'company-id-123', dto);

      expect(mockTx.vesselAssignment.update).toHaveBeenCalledWith({
        where: { id: 'assign-1' },
        data: {
          masterId: 'new-master-uuid',
          responsibility: 'INCOMPLETE',
          effectiveFrom: new Date(dto.effectiveFrom),
          reasonForChange: 'Reassignment',
          notes: null,
        },
      });
      expect(mockTx.vessel.update).toHaveBeenCalledWith({
        where: { id: 'vessel-1' },
        data: { masterId: 'new-master-uuid' },
      });
      expect(result.status).toEqual(HttpStatus.OK);
      expect((result as any).data.affectedVesselCount).toEqual(1);
    });
  });

  describe('update assignment with history tracking', () => {
    it('should log history when a role changes on assignment update', async () => {
      const existingAssignment = {
        id: 'assign-uuid',
        vesselId: 'vessel-uuid',
        companyId: 'company-id-123',
        techSupId: 'old-ts-uuid',
        marineSupId: 'old-ms-uuid',
      };

      mockTx.vesselAssignment.findFirst.mockResolvedValue(existingAssignment);
      mockTx.vesselAssignment.update.mockResolvedValue({
        ...existingAssignment,
        techSupId: 'new-ts-uuid',
      });

      const updateDto = {
        techSupId: 'new-ts-uuid',
        reasonForChange: 'Update reason',
      };

      await service.update(mockUser, 'assign-uuid', 'company-id-123', updateDto);

      expect(mockTx.vesselAssignmentHistory.createMany).toHaveBeenCalledWith({
        data: [
          {
            assignmentId: 'assign-uuid',
            vesselId: 'vessel-uuid',
            companyId: 'company-id-123',
            roleName: 'Technical Superintendent',
            oldUserId: 'old-ts-uuid',
            newUserId: 'new-ts-uuid',
            changedById: 'user-id-123',
            effectiveFrom: expect.any(Date),
            reasonForChange: 'Update reason',
            notes: null,
          },
        ],
      });
    });
  });

  describe('getHistory', () => {
    it('should return history list with pagination metadata', async () => {
      const mockHistory = [
        {
          id: 'history-1',
          vesselId: 'vessel-uuid',
          companyId: 'company-id-123',
          roleName: 'Technical Superintendent',
          oldUser: { id: 'old-id', name: 'Old User', email: 'old@mail.com' },
          newUser: { id: 'new-id', name: 'New User', email: 'new@mail.com' },
        },
      ];

      mockTx.vesselAssignmentHistory.findMany.mockResolvedValue(mockHistory);
      mockTx.vesselAssignmentHistory.count.mockResolvedValue(1);

      const result = await service.getHistory(mockUser, 'vessel-uuid', 'company-id-123', 1, 10);

      expect(mockTx.vesselAssignmentHistory.findMany).toHaveBeenCalledWith({
        skip: 0,
        take: 10,
        where: {
          vesselId: 'vessel-uuid',
          companyId: 'company-id-123',
        },
        orderBy: {
          createdAt: 'desc',
        },
        include: {
          oldUser: { select: { id: true, name: true, email: true } },
          newUser: { select: { id: true, name: true, email: true } },
          changedBy: { select: { id: true, name: true, email: true } },
        },
      });
      expect(mockTx.vesselAssignmentHistory.count).toHaveBeenCalledWith({
        where: {
          vesselId: 'vessel-uuid',
          companyId: 'company-id-123',
        },
      });
      expect(result).toEqual({
        status: HttpStatus.OK,
        message: 'Assignment history retrieved successfully',
        data: {
          history: mockHistory,
          meta: {
            total: 1,
            page: 1,
            limit: 10,
            totalPages: 1,
          },
        },
      });
    });
  });

  describe('create responsibility status calculation', () => {
    it('should set responsibility to COMPLETED when all 4 superintendent/DPA fields are provided', async () => {
      const createDto = {
        vesselId: 'vessel-uuid',
        companyId: 'company-uuid',
        techSupId: 'ts-uuid',
        marineSupId: 'ms-uuid',
        hseSupId: 'hse-uuid',
        dpaId: 'dpa-uuid',
      };

      mockTx.vesselAssignment.create.mockResolvedValue({
        id: 'assign-uuid',
        ...createDto,
        responsibility: 'COMPLETED',
      });

      await service.create(createDto, mockUser);

      expect(mockTx.vesselAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          responsibility: 'COMPLETED',
        }),
        include: expect.any(Object),
      });
    });

    it('should set responsibility to INCOMPLETE when any of the 4 superintendent/DPA fields is missing', async () => {
      const createDto = {
        vesselId: 'vessel-uuid',
        companyId: 'company-uuid',
        techSupId: 'ts-uuid',
        marineSupId: 'ms-uuid',
        dpaId: 'dpa-uuid',
      };

      mockTx.vesselAssignment.create.mockResolvedValue({
        id: 'assign-uuid',
        ...createDto,
        responsibility: 'INCOMPLETE',
      });

      await service.create(createDto, mockUser);

      expect(mockTx.vesselAssignment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          responsibility: 'INCOMPLETE',
        }),
        include: expect.any(Object),
      });
    });
  });

  describe('update responsibility status calculation', () => {
    it('should set responsibility to COMPLETED when updating remaining fields', async () => {
      const existingAssignment = {
        id: 'assign-uuid',
        vesselId: 'vessel-uuid',
        companyId: 'company-id-123',
        techSupId: 'ts-uuid',
        marineSupId: 'ms-uuid',
        hseSupId: null,
        dpaId: 'dpa-uuid',
      };

      mockTx.vesselAssignment.findFirst.mockResolvedValue(existingAssignment);
      mockTx.vesselAssignment.update.mockResolvedValue({
        ...existingAssignment,
        hseSupId: 'hse-uuid',
        responsibility: 'COMPLETED',
      });

      const updateDto = {
        hseSupId: 'hse-uuid',
      };

      await service.update(mockUser, 'assign-uuid', 'company-id-123', updateDto);

      expect(mockTx.vesselAssignment.update).toHaveBeenCalledWith({
        where: { id: 'assign-uuid' },
        data: expect.objectContaining({
          hseSupId: 'hse-uuid',
          responsibility: 'COMPLETED',
        }),
        include: expect.any(Object),
      });
    });

    it('should set responsibility to INCOMPLETE when updating a field to null', async () => {
      const existingAssignment = {
        id: 'assign-uuid',
        vesselId: 'vessel-uuid',
        companyId: 'company-id-123',
        techSupId: 'ts-uuid',
        marineSupId: 'ms-uuid',
        hseSupId: 'hse-uuid',
        dpaId: 'dpa-uuid',
      };

      mockTx.vesselAssignment.findFirst.mockResolvedValue(existingAssignment);
      mockTx.vesselAssignment.update.mockResolvedValue({
        ...existingAssignment,
        techSupId: null,
        responsibility: 'INCOMPLETE',
      });

      const updateDto = {
        techSupId: null,
      };

      await service.update(mockUser, 'assign-uuid', 'company-id-123', updateDto);

      expect(mockTx.vesselAssignment.update).toHaveBeenCalledWith({
        where: { id: 'assign-uuid' },
        data: expect.objectContaining({
          techSupId: null,
          responsibility: 'INCOMPLETE',
        }),
        include: expect.any(Object),
      });
    });
  });
});
