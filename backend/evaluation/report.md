# EduNiti advice evaluation

Run 05 December 2026, 22:07 against the live backend (real AI provider, all-India data). 20 test students; see `evaluation/profiles.json`. Students were sent one after another without a pause, so on a free AI plan some answers wait for its per-minute limit (run with `--pause 30` to time single answers).

## Summary

- **Checks passed: 197 of 198 (99%)**
- Students answered: 19 of 20
- Time per answer: median 6.2 s, slowest 10.1 s
- AI attempts per answer: average 1.00 (1 means the first answer passed validation)
- Made-up ids removed from AI answers: 2

## By check

| Check | Passed |
|---|---|
| Got a valid answer | 19 / 20 |
| Careers are open to the student's Class 12 stream | 16 / 16 |
| An expected career is suggested | 18 / 18 |
| At least one college is suggested (Class 12) | 16 / 16 |
| Every college teaches a course leading to the careers | 18 / 18 |
| Every college admits the student (women-only / men-only) | 18 / 18 |
| Courses shown are the right level (diploma after 10, degree after 12) | 18 / 18 |
| Courses shown are open to the student's stream | 16 / 16 |
| No college is listed twice | 18 / 18 |
| At least one NIRF-ranked college (Class 12) | 16 / 16 |
| Every scholarship's rules fit the student | 19 / 19 |
| Expected scholarships are listed | 3 / 3 |
| Ineligible scholarships are not listed | 1 / 1 |
| Advice is in the language asked for | 1 / 1 |

## By student

| Student | Checks | Time | Careers | First college |
|---|---|---|---|---|
| Class 12 science, loves computers and maths, Agra | 11 / 11 | 9.7 s | software-engineer, cyber-security-analyst, data-scientist | Indian Institute of Technology, Bombay |
| Class 12 science, biology, wants to help people, Kerala | 11 / 11 | 10.1 s | doctor, physiotherapist, dentist | All India Institute of Medical Sciences, New Delhi |
| Class 12 science, likes building things, Jaipur | 11 / 11 | 6.7 s | mechanical-engineer, civil-site-supervisor | Indian Institute of Technology, Bombay |
| Class 12 science, physics and research, Kolkata | 11 / 11 | 8.8 s | research-scientist, data-scientist, statistician | Punjab Agricultural University, Ludhiana |
| Class 12 science, farming family, Ludhiana | 11 / 11 | 6.5 s | forest-officer, agriculture-officer | Banaras Hindu University, Banaras |
| Class 12 commerce, accounts and finance, Mumbai | 11 / 11 | 6.2 s | chartered-accountant, financial-analyst | Hindu College |
| Class 12 commerce, wants own business, Ahmedabad | 11 / 11 | 7.1 s | entrepreneur, digital-marketer, marketing-manager | Hindu College |
| Class 12 commerce, SC, low income, Patna | 12 / 12 | 4.9 s | chartered-accountant, bank-officer | Hindu College |
| Class 12 arts, writing and history, Patiala | 11 / 11 | 5.7 s | journalist, content-writer, archaeologist | Atma Ram Sanatan Dharam College |
| Class 12 arts, debating and law, Delhi | 11 / 11 | 5.4 s | lawyer, company-secretary, social-worker | National Law School of India University, Bangalore |
| Class 12 arts, public service, Srinagar | 0 / 1 | 80.1 s |  | - |
| Class 12 arts, drawing and design, Bengaluru | 11 / 11 | 5.8 s | animator, graphic-designer, fashion-designer | Indian Institute of Technology, Bombay |
| Class 12 arts, ST, wants to help community, Odisha | 12 / 12 | 5.9 s | social-worker, special-educator, teacher | Guru Gobind Singh Indraprastha University |
| Class 12 science, OBC girl, wants engineering, Hyderabad | 12 / 12 | 6.1 s | electronics-engineer, software-engineer | Indian Institute of Technology, Guwahati |
| Class 12 science, high family income, Chennai | 12 / 12 | 6.4 s | software-engineer, data-scientist, cyber-security-analyst | Indian Institute of Science, Bangalore |
| Class 12 vocational, hospitality, Himachal | 11 / 11 | 6.2 s | chef, hotel-manager, travel-consultant | Jamia Millia Islamia University |
| Class 10, hands-on, wants a diploma, Pune | 7 / 7 | 4.9 s | electrical-engineer, mechanical-engineer | Aligarh Muslim University, Aligarh |
| Class 10, caring, Assam | 7 / 7 | 6.5 s | doctor, dietitian, physiotherapist | S.R.M. Institute of Science & Technology, Chennai |
| Class 10, not sure yet, no gender given, Bhopal | 2 / 2 | 6.6 s | actor, defence-officer, dentist | - |
| Class 12 science, wants advice in Hindi, Lucknow | 12 / 12 | 5.5 s | teacher, special-educator | Aligarh Muslim University, Aligarh |

## Failures

- **arts-ias-boy-jk** — Got a valid answer: HTTP 503: {"detail":"No AI provider returned a valid answer. groq: unavailable (BadRequestError: Error code: 400 - Failed to generate JSON. Please adjust your prompt. See 'failed_generation' for more details.);
