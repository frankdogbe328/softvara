const nodemailer = require("nodemailer");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.example.com",
    port: process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT) : 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const { firstName, lastName, email, company, service, budget, message } =
    req.body;

  const mailText = `New Project Brief Submission\n\nName: ${firstName} ${lastName}\nEmail: ${email}\nCompany: ${company || "N/A"}\nService Needed: ${service || "N/A"}\nBudget: ${budget || "N/A"}\nMessage: ${message}`;

  try {
    await transporter.sendMail({
      from: email,
      to: process.env.RECEIVER_EMAIL || "softvara328@gmail.com",
      subject: `New Project Brief from ${firstName} ${lastName}`,
      text: mailText,
    });
    res.status(200).send("Message sent successfully!");
  } catch (error) {
    res.status(500).send("Error sending message.");
  }
};
