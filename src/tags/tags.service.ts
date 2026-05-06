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
import { RlsUserContext } from '../common/interfaces/rls-user-context.interface';

@Injectable()
export class TagsService {
    constructor(private readonly prisma: PrismaService) { }

    // ----------------------------------------------
    // CREATE TAG
    // ----------------------------------------------
    async create(createTagDto: CreateTagDto, user: RlsUserContext) {
        try {
            if (!createTagDto) {
                throw new HttpException(pleaseProvideRequireFields, HttpStatus.BAD_REQUEST);
            }

            const companyId = user.companyId || createTagDto.companyId;

            if (!companyId) {
                throw new HttpException(pleaseProvideValidCompanyId, HttpStatus.BAD_REQUEST);
            }

            createTagDto.title = createTagDto.title.trim();

            return await this.prisma.withRLS(user, async (tx) => {
                const existingTitle = await tx.tag.findFirst({
                    where: {
                        companyId: companyId,
                        title: { equals: createTagDto.title, mode: 'insensitive' },
                        isDeleted: false
                    },
                });

                if (existingTitle) {
                    throw new HttpException(tagAlreadyExists, HttpStatus.BAD_REQUEST);
                }

                const existingColor = await tx.tag.findFirst({
                    where: {
                        companyId: companyId,
                        color: createTagDto.color,
                        isDeleted: false
                    },
                });

                if (existingColor) {
                    throw new HttpException(tagColorAlreadyExists, HttpStatus.BAD_REQUEST);
                }

                const newTag = await tx.tag.create({
                    data: {
                        title: createTagDto.title,
                        color: createTagDto.color,
                        companyId: companyId,
                    },
                });

                return response(HttpStatus.CREATED, tagCreatedSuccessfully, newTag);
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // GET ALL TAGS
    // ----------------------------------------------
    async findAllTags(user: RlsUserContext, page: number, limit: number, search: string, companyId: string) {
        try {
            return await this.prisma.withRLS(user, async (tx) => {
                const whereCondition: any = {
                    isDeleted: false,
                    companyId,
                };

                if (search) {
                    whereCondition.title = { contains: search, mode: 'insensitive' };
                }

                const tags = await tx.tag.findMany({
                    skip: (page - 1) * limit,
                    take: limit,
                    where: whereCondition,
                    orderBy: {
                        createdAt: 'desc',
                    },
                });

                return response(HttpStatus.OK, tagFoundSuccessfully, tags);
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // GET TAG BY ID
    // ----------------------------------------------
    async findTagById(user: RlsUserContext, id: string, companyId?: string) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            return await this.prisma.withRLS(user, async (tx) => {
                const where: any = {
                    id,
                    isDeleted: false,
                    companyId
                };

                const tag = await tx.tag.findFirst({ where });

                if (!tag) {
                    throw new HttpException(tagNotFound, HttpStatus.NOT_FOUND);
                }

                return response(HttpStatus.OK, tagFoundSuccessfully, tag);
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // UPDATE TAG
    // ----------------------------------------------
    async updateTag(user: RlsUserContext, id: string, updateTagDto: UpdateTagDto) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            return await this.prisma.withRLS(user, async (tx) => {
                const tag = await tx.tag.findFirst({
                    where: { id, isDeleted: false }
                });

                if (!tag) {
                    throw new HttpException(tagNotFound, HttpStatus.NOT_FOUND);
                }

                if (updateTagDto.title) {
                    updateTagDto.title = updateTagDto.title.trim();

                    const existingTag = await tx.tag.findFirst({
                        where: {
                            title: updateTagDto.title,
                            companyId: tag.companyId,
                            isDeleted: false,
                            NOT: { id }
                        },
                    });

                    if (existingTag) {
                        throw new HttpException(tagAlreadyExists, HttpStatus.BAD_REQUEST);
                    }
                }

                const updatedTag = await tx.tag.update({
                    where: { id },
                    data: updateTagDto,
                });

                return response(HttpStatus.OK, tagUpdatedSuccessfully, updatedTag);
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }

    // ----------------------------------------------
    // DELETE TAG
    // ----------------------------------------------
    async deleteTag(user: RlsUserContext, id: string) {
        try {
            if (!id) {
                throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
            }

            return await this.prisma.withRLS(user, async (tx) => {
                const tag = await tx.tag.findFirst({
                    where: { id, isDeleted: false }
                });

                if (!tag) {
                    throw new HttpException(tagNotFound, HttpStatus.BAD_REQUEST);
                }

                const softDeletedTag = await tx.tag.update({
                    where: { id },
                    data: { isDeleted: true }
                });

                return response(HttpStatus.OK, tagDeletedSuccessfully, softDeletedTag);
            });
        } catch (error) {
            return errorResponse(error.status || HttpStatus.INTERNAL_SERVER_ERROR, error.message || internalServerError);
        }
    }
}
