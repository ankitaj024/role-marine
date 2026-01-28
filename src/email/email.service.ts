import { MailerService } from "@nestjs-modules/mailer";
import { Injectable } from "@nestjs/common";

@Injectable()
export class EmailService {
    constructor(private mailerService: MailerService) { }

    private sendEmail(config) {
        return this.mailerService.sendMail(config);
    }

    async sendWelcomeEmail(email: string, username: string, activationLink: string, company: string) {
        const year = new Date().getFullYear();

        const emailConfig = {
            to: email,
            from: `"${company} Team" <feedback@pulsemarine.ai>`,
            subject: `Welcome to ${company} - Set Password`,
            text: `Welcome to ${company}! Your email is ${email}. Please verify your account here: ${activationLink}`,
            html: `
      <!DOCTYPE html>
      <html>
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Welcome to ${company}</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f4f5f7; color: #333;">
          
          <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f4f5f7; padding: 40px 0;">
              <tr>
                  <td align="center">
                      
                      <table border="0" cellpadding="0" cellspacing="0" width="600" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                          
                          <tr>
                              <td bgcolor="#27293d" align="center" style="padding: 30px 40px;">
                                  <h1 style="color: #ffffff; font-size: 24px; margin: 0; font-weight: 600; letter-spacing: 1px;">${company.toUpperCase()}</h1>
                              </td>
                          </tr>

                          <tr>
                              <td style="padding: 40px;">
                                  <h2 style="color: #27293d; font-size: 20px; margin-top: 0; margin-bottom: 20px;">Hello, ${username}!</h2>
                                  
                                  <p style="font-size: 16px; line-height: 1.6; color: #555555; margin-bottom: 24px;">
                                      Welcome to <strong>${company}</strong>. Your account has been created successfully by our administration team.
                                  </p>

                                  <div style="background-color: #f8f9fa; border: 1px solid #e9ecef; border-radius: 6px; padding: 20px; margin-bottom: 30px;">
                                      <p style="margin: 0; font-size: 14px; color: #8898aa; text-transform: uppercase; letter-spacing: 0.5px; font-weight: bold;">Your email</p>
                                      <p style="margin: 5px 0 0 0; font-size: 18px; color: #27293d; font-weight: 500;">${email}</p>
                                  </div>

                                  <p style="font-size: 16px; line-height: 1.6; color: #555555; margin-bottom: 30px;">
                                      Please click the button below to verify your email address and set your secure password.
                                  </p>

                                  <table border="0" cellpadding="0" cellspacing="0" width="100%">
                                      <tr>
                                          <td align="center">
                                              <a href="${activationLink}" target="_blank" style="background-color: #007bff; color: #ffffff; padding: 14px 30px; border-radius: 5px; text-decoration: none; font-weight: bold; font-size: 16px; display: inline-block; box-shadow: 0 4px 6px rgba(0, 123, 255, 0.2);">
                                                  Set Password
                                              </a>
                                          </td>
                                      </tr>
                                  </table>

                                  <p style="font-size: 14px; color: #999; margin-top: 30px; text-align: center;">
                                      This link is valid for 24 hours.
                                  </p>
                              </td>
                          </tr>

                          <tr>
                              <td bgcolor="#f8f9fa" style="padding: 20px 40px; border-top: 1px solid #eeeeee; text-align: center;">
                                  <p style="font-size: 12px; color: #999999; margin: 0; line-height: 1.4;">
                                      &copy; ${year} ${company}. All rights reserved.<br>
                                      If you didn't expect this email, please ignore it or contact support.
                                  </p>
                              </td>
                          </tr>

                      </table>
                      <p style="margin-top: 20px; font-size: 12px; color: #aaaaaa; max-width: 600px; word-break: break-all; text-align: center;">
                          Trouble clicking? Copy this link: <a href="${activationLink}" style="color: #999;">${activationLink}</a>
                      </p>

                  </td>
              </tr>
          </table>
      </body>
      </html>
      `,
        };

        try {
            await this.sendEmail(emailConfig);
            return true;
        } catch (error) {
            console.error("Error sending welcome email:", error);
            return false;
        }
    }

    async sendOtpEmail(email: string, username: string, otp: string, company: string) {
        const year = new Date().getFullYear();

        const emailConfig = {
            to: email,
            from: `"${company} Team" <feedback@pulsemarine.ai>`,
            subject: `${company} - Password Reset Verification`,
            text: `Hello ${username}, your verification code is ${otp}. It is valid for 10 minutes.`,
            html: `
      <!DOCTYPE html>
      <html>
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Reset Password OTP</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f4f5f7; color: #333;">
          
          <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f4f5f7; padding: 40px 0;">
              <tr>
                  <td align="center">
                      
                      <table border="0" cellpadding="0" cellspacing="0" width="600" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                          
                          <tr>
                              <td bgcolor="#27293d" align="center" style="padding: 30px 40px;">
                                  <h1 style="color: #ffffff; font-size: 24px; margin: 0; font-weight: 600; letter-spacing: 1px;">${company.toUpperCase()}</h1>
                              </td>
                          </tr>

                          <tr>
                              <td style="padding: 40px;">
                                  <h2 style="color: #27293d; font-size: 20px; margin-top: 0; margin-bottom: 20px;">Hello, ${username}!</h2>
                                  
                                  <p style="font-size: 16px; line-height: 1.6; color: #555555; margin-bottom: 24px;">
                                      We received a request to reset the password for your account. Please use the verification code below to complete the process.
                                  </p>

                                  <div style="background-color: #f0f4f8; border: 1px dashed #007bff; border-radius: 8px; padding: 25px; margin: 30px 0; text-align: center;">
                                      <span style="font-size: 14px; color: #6c757d; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 10px;">Verification Code</span>
                                      <span style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 700; color: #27293d; letter-spacing: 5px;">${otp}</span>
                                  </div>

                                  <p style="font-size: 14px; color: #dc3545; margin-bottom: 30px; text-align: center; font-weight: 500;">
                                      This code will expire in 10 minutes.
                                  </p>

                                  <p style="font-size: 15px; line-height: 1.6; color: #555555;">
                                      If you did not request this change, please ignore this email. No changes have been made to your account.
                                  </p>
                              </td>
                          </tr>

                          <tr>
                              <td bgcolor="#f8f9fa" style="padding: 20px 40px; border-top: 1px solid #eeeeee; text-align: center;">
                                  <p style="font-size: 12px; color: #999999; margin: 0; line-height: 1.4;">
                                      &copy; ${year} ${company}. All rights reserved.<br>
                                      <span style="color: #bbbbbb;">This is an automated message, please do not reply.</span>
                                  </p>
                              </td>
                          </tr>

                      </table>

                  </td>
              </tr>
          </table>
      </body>
      </html>
      `,
        };

        try {
            await this.sendEmail(emailConfig);
            return true;
        } catch (error) {
            console.error("Error sending OTP email:", error);
            return false;
        }
    }
    async sendNotificationEmail(email: string, title: string, message: string, company: string = 'Pulse Marine') {
        const year = new Date().getFullYear();

        const emailConfig = {
            to: email,
            from: `"${company} Team" <feedback@pulsemarine.ai>`,
            subject: `New Notification: ${title}`,
            text: `Hello, you have a new notification: ${title}. ${message}`,
            html: `
      <!DOCTYPE html>
      <html>
      <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>New Notification</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f4f5f7; color: #333;">
          
          <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #f4f5f7; padding: 40px 0;">
              <tr>
                  <td align="center">
                      
                      <table border="0" cellpadding="0" cellspacing="0" width="600" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
                          
                          <tr>
                              <td bgcolor="#27293d" align="center" style="padding: 20px 40px;">
                                  <h1 style="color: #ffffff; font-size: 20px; margin: 0; font-weight: 600; letter-spacing: 1px;">${company.toUpperCase()}</h1>
                              </td>
                          </tr>

                          <tr>
                              <td style="padding: 40px;">
                                  <h2 style="color: #27293d; font-size: 18px; margin-top: 0; margin-bottom: 20px;">New Notification</h2>
                                  
                                  <div style="background-color: #f8f9fa; border-left: 4px solid #007bff; padding: 15px; margin-bottom: 20px;">
                                      <h3 style="margin: 0 0 10px 0; font-size: 16px; color: #27293d;">${title}</h3>
                                      <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #555555;">
                                          ${message}
                                      </p>
                                  </div>

                                  <p style="font-size: 14px; line-height: 1.6; color: #555555; margin-bottom: 10px;">
                                      You can view more details by logging into your account.
                                  </p>
                              </td>
                          </tr>

                          <tr>
                              <td bgcolor="#f8f9fa" style="padding: 15px 40px; border-top: 1px solid #eeeeee; text-align: center;">
                                  <p style="font-size: 11px; color: #999999; margin: 0; line-height: 1.4;">
                                      &copy; ${year} ${company}. All rights reserved.<br>
                                      <span style="color: #bbbbbb;">This is an automated notification, please do not reply.</span>
                                  </p>
                              </td>
                          </tr>

                      </table>

                  </td>
              </tr>
          </table>
      </body>
      </html>
      `,
        };

        try {
            await this.sendEmail(emailConfig);
            return true;
        } catch (error) {
            console.error("Error sending notification email:", error);
            // We don't want to throw error here as it might block the notification flow
            return false;
        }
    }
}