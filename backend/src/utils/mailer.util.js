const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
});

const sendResetOtpEmail = async ({ to, fullName, otp }) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #FCF7F1; border: 1px solid #EAD8C7; border-radius: 16px; overflow: hidden;">
      <div style="background: #4A2C2A; padding: 20px 24px; text-align: center;">
        <h2 style="margin: 0; color: #FFF7EE; letter-spacing: 1px;">LH Bakery</h2>
        <p style="margin: 4px 0 0; color: #E8C5A0; font-size: 12px;">Lắng nghe - Hoàn thiện</p>
      </div>
      <div style="padding: 28px 24px; color: #4A2C2A;">
        <p style="margin-top: 0;">Xin chào <strong>${fullName}</strong>,</p>
        <p>Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản tại <strong>LH Bakery</strong>. Đây là mã xác nhận của bạn:</p>
        <div style="margin: 24px 0; text-align: center;">
          <span style="display: inline-block; padding: 14px 32px; background: #FFFFFF; border: 2px dashed #C87D55; border-radius: 12px; font-size: 28px; font-weight: bold; letter-spacing: 8px; color: #4A2C2A;">
            ${otp}
          </span>
        </div>
        <p style="font-size: 13px; color: #8C6B5E;">Mã có hiệu lực trong vòng <strong>10 phút</strong>. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.</p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"LH Bakery" <${process.env.GMAIL_USER}>`,
    to,
    subject: `[LH Bakery] Mã xác nhận đặt lại mật khẩu: ${otp}`,
    html,
  });
};

module.exports = { sendResetOtpEmail };