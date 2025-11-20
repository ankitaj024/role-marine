import { MailerService } from "@nestjs-modules/mailer";
import { Injectable } from "@nestjs/common";

@Injectable()
export class EmailService {
  constructor(private mailerService: MailerService) {}

  sendEmail(config) {
    return this.mailerService.sendMail(config);
  }
  sendInvitation(email, otp) {
    const emailConfig = {
      to: email,
      from: "Rolling Around <admin@rollingaround.app>",
      subject: "OTP to change password",
      html: `
      <!DOCTYPE html>
      <html>
      <head>
          <title>Reset Your Password</title>
      </head>
      <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8f9fa; margin: 0; padding: 0; display: flex; justify-content: center; align-items: center; height: 100vh;">
          <div style="max-width: 600px; padding: 20px; background-color: #fff; border-radius: 10px; box-shadow: 0 0 20px rgba(0, 0, 0, 0.1); border: 1px solid #e0e0e0;">
              <p style="color: #333; font-size: 18px; margin-bottom: 20px;">Hi,</p>
              <p style="color: #333; font-size: 18px; margin-bottom: 20px;">We received a request to reset your password. Use the OTP below to proceed:</p>
              <p style="font-weight: bold; color: #27293d; font-size: 24px; margin-bottom: 20px;">${otp}</p>
              <p style="color: #333; font-size: 18px; margin-bottom: 20px;">If you didn't request a password reset, please ignore this email.</p>
              <p style="color: #333; font-size: 18px; margin-bottom: 20px;">Thanks</p>
          </div>
      </body>
      </html>
      
  `,
    };
    return this.sendEmail(emailConfig)
      .then(() => {
        return true;
      })
      .catch(() => {
        return false;
      });
  }
}