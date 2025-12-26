import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};


async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips unknown fields
      forbidNonWhitelisted: true, // throws error for invalid fields
      transform: true, // transforms payloads to DTO instances
    }),
  );

  app.enableCors({
    origin: process.env.ALLOWED_ORIGIN_URL,
    credentials: true,
  });

  // Swagger Configuration
  const config = new DocumentBuilder()
    .setTitle('OSV Defect Tracker API')
    .setDescription('API documentation for OSV Defect Tracker Backend')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description: 'Enter JWT token',
        in: 'header',
      },
      'JWT-auth', // This name here is important for matching up with @ApiBearerAuth() in your controller!
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);

  document.tags = [
    { name: 'Authentication' },
    { name: 'Super Admin' },
    { name: 'Company' },
    { name: 'Users' },
  ];

  SwaggerModule.setup('documentation', app, document);

  await app.listen(process.env.PORT || 3001);
  console.log(
    `Application is running on: http://localhost:${process.env.PORT || 3001}`,
  );
  console.log(
    `Swagger documentation is available at: http://localhost:${
      process.env.PORT || 3001
    }/documentation`,
  );
  console.log(process.env.COOKIE_SECURE, process.env.COOKIE_SAMESITE);
}
bootstrap();
