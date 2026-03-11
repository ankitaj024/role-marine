import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import {
    internalServerError,
    pleaseProvideRequireFields,
    pleaseProvideValidId,
    pleaseProvideValidCompanyId,
    tagAlreadyExists,
    tagCreatedSuccessfully,
    tagDeletedSuccessfully,
    tagFoundSuccessfully,
    tagNotFound,
    tagUpdatedSuccessfully,
    tagColorAlreadyExists,
} from '../utils/constant';
import { PrismaService } from '../prisma/prisma.service';
import { errorResponse, response } from '../utils/common';

@Injectable()
export class TagsService {
    constructor(private readonly prisma: PrismaService) { }

    // ----------------------------------------------
    // CREATE TAG
    // ----------------------------------------------
    async create(createTagDto: CreateTagDto, user: any) {
        try {
            if (!createTagDto) {
                throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
            }

            const companyId = user.companyId || createTagDto.companyId;

            if (!companyId) {
                throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
            }

            createTagDto.title = createTagDto.title.trim();

            // Check if tag already exists for this company
            const existingTag = await this.prisma.tag.findFirst({
                where: {
                    companyId: companyId,
                    color: createTagDto.color,
                    isDeleted: false
                },
            });

            if (existingTag) {
                throw new HttpException(tagColorAlreadyExists, HttpStatus.BAD_REQUEST);
            }

            const newTag = await this.prisma.tag.create({
                data: {
                    title: createTagDto.title,
                    color: createTagDto.color,
                    companyId: companyId,
                },
            });

            return response(HttpStatus.CREATED, tagCreatedSuccessfully, newTag);
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // GET ALL TAGS
    // ----------------------------------------------
    async findAllTags(page: number, limit: number, search: string, companyId: string) {
        try {
            const whereCondition: any = {
                isDeleted: false,
            }

            whereCondition.companyId = companyId;

            if (search) {
                whereCondition.title = { contains: search, mode: 'insensitive' };
            }

            const [tags, total] = await Promise.all([
                this.prisma.tag.findMany({
                    skip: (page - 1) * limit,
                    take: limit,
                    where: whereCondition,
                    orderBy: {
                        createdAt: 'desc',
                    },
                }),
                this.prisma.tag.count({ where: whereCondition }),
            ]);

            return response(HttpStatus.OK, tagFoundSuccessfully, {
                tags: tags,
                meta: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // GET TAG BY ID
    // ----------------------------------------------
    async findTagById(id: string, companyId?: string) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            const where: any = {
                id,
                isDeleted: false,
                companyId
            };

            const tag = await this.prisma.tag.findFirst({
                where
            });

            if (!tag) {
                throw new HttpException(tagNotFound, HttpStatus.NOT_FOUND);
            }

            return response(HttpStatus.OK, tagFoundSuccessfully, tag);
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // UPDATE TAG
    // ----------------------------------------------
    async updateTag(id: string, updateTagDto: UpdateTagDto) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            const tag = await this.prisma.tag.findFirst({
                where: {
                    id,
                    isDeleted: false
                }
            });

            if (!tag) {
                throw new HttpException(tagNotFound, HttpStatus.NOT_FOUND);
            }

            if (updateTagDto.title) {
                updateTagDto.title = updateTagDto.title.trim();

                const existingTag = await this.prisma.tag.findFirst({
                    where: {
                        title: updateTagDto.title,
                        companyId: tag.companyId,
                        isDeleted: false,
                        NOT: {
                            id: id
                        }
                    },
                });

                if (existingTag) {
                    throw new HttpException(tagAlreadyExists, HttpStatus.BAD_REQUEST);
                }
            }

            const updatedTag = await this.prisma.tag.update({
                where: { id },
                data: updateTagDto,
            });

            return response(HttpStatus.OK, tagUpdatedSuccessfully, updatedTag);
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // DELETE TAG
    // ----------------------------------------------
    async deleteTag(id: string) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            const tag = await this.prisma.tag.findFirst({
                where: {
                    id,
                    isDeleted: false
                }
            });

            if (!tag) {
                throw new HttpException(tagNotFound, HttpStatus.BAD_REQUEST);
            }

            // Soft delete
            const softDeletedTag = await this.prisma.tag.update({
                where: { id },
                data: { isDeleted: true }
            });

            return response(HttpStatus.OK, tagDeletedSuccessfully, softDeletedTag);
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }
}
