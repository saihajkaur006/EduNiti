"""Sends plain-text emails (only "forgot password" links for now).

With SMTP settings in .env it sends through that server. Without them it writes the email to the
server log and keeps it in `outbox`, so password reset can be tried locally and tested.
"""
import logging
import smtplib
import ssl
from email.message import EmailMessage

from ..config import Settings

log = logging.getLogger("eduniti.mail")


class Mailer:
    def __init__(self, settings: Settings):
        self.s = settings
        self.outbox: list[EmailMessage] = []  # emails written to the log instead of sent

    @property
    def sends_real_email(self) -> bool:
        return bool(self.s.smtp_host)

    def _password(self) -> str:
        # Gmail shows app passwords in groups ("abcd efgh ijkl mnop"); the real password has no spaces.
        if self.s.smtp_host.strip().lower() == "smtp.gmail.com":
            return self.s.smtp_password.replace(" ", "")
        return self.s.smtp_password

    def send(self, to: str, subject: str, body: str) -> None:
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = self.s.mail_from, to, subject
        msg.set_content(body)
        if not self.sends_real_email:
            self.outbox = (self.outbox + [msg])[-20:]
            log.warning("No SMTP server set, so this email was not sent. To: %s\n%s", to, body)
            return
        try:
            with smtplib.SMTP(self.s.smtp_host, self.s.smtp_port, timeout=20) as smtp:
                if self.s.smtp_starttls:
                    smtp.starttls(context=ssl.create_default_context())
                if self.s.smtp_user:
                    smtp.login(self.s.smtp_user, self._password())
                smtp.send_message(msg)
        except (OSError, smtplib.SMTPException) as e:
            # Runs after the answer was sent, so the student is never told whether the email exists.
            log.error("Could not send email to %s: %s", to, e)
