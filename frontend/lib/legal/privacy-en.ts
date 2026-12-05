import type { LegalDoc } from "./types";

export const privacyEn: LegalDoc = {
  lang: "en",
  title: "Privacy Policy",
  updatedLabel: "Last updated",
  updated: "2026-12-05",
  intro:
    "This policy explains what data is processed when you use Studere, where it is stored, who it is shared with and what rights you have. It is governed by Uruguay's Law N.º 18.331 on Personal Data Protection, its implementing Decree 414/009 and complementary rules.",
  sections: [
    {
      id: "controller",
      heading: "1. Data controller",
      paragraphs: [
        "The data controller is Juan Pablo Zanolli, with registered address in Maldonado, Uruguay, and contact at [contact email].",
      ],
    },
    {
      id: "data-processed",
      heading: "2. What data is processed",
      paragraphs: ["We process the following categories of data:"],
      list: [
        "Account data: email, name and authentication method, provided through Clerk.",
        "Study content: audio recordings, transcripts, notes and images uploaded by the User, processed transiently to generate study material.",
        "Study statistics: quiz and flashcard attempts, stored solely on the User's device.",
        "Payment data: processed exclusively by the payment processor; we neither receive nor store card data.",
      ],
      afterList: [
        "We do not use third-party analytics, tracking pixels, or sell or share personal data for advertising purposes. Studere does not use the User's content to train AI models.",
        "Technical logs: the server keeps error logs without class content, only as long as needed to operate and protect the Service.",
      ],
    },
    {
      id: "storage",
      heading: "3. Where data is stored",
      paragraphs: [
        "The application is local-first: study data is stored in your browser's storage, on the User's device, and is not uploaded to Studere servers, except as needed for AI processing.",
        "Audio, transcripts, images and, when the class belongs to a subject with a programme, the titles of its topics are sent transiently to third-party AI providers (a language model and, when audio is uploaded, a transcription service) for processing and are not persistently stored as part of the Service.",
        "A course programme the User uploads (pasted text, PDF, CSV or photos) is sent to the AI provider to be read. The result (weeks, topics and bibliography) is kept on the server for a short time, identified only by a fingerprint (hash) of the content and with no account data, so that if another User uploads the same programme they receive that result without it being processed again. The reviewed programme is saved in your browser's storage.",
        "Account data is managed by Clerk, which acts as a data processor.",
      ],
    },
    {
      id: "processors",
      heading: "4. Data processors",
      paragraphs: ["We use the following processors:"],
      list: [
        "Clerk (authentication and account data).",
        "AgentRouter (agentrouter.org), an intermediary that passes each request to a third-party language model (content generation, reading photos and course programmes, and the chat with Stude), and [transcription provider, to be confirmed] (audio transcription). The model provider handles the content under its own terms; we choose models whose providers state that they do not use content sent through their API for training.",
        "Upstash (daily usage counters per account and per IP address, with no class content).",
        "Polar Software, Inc. (polar.sh), which sells the subscription as merchant of record: it receives the email, country and payment details the User enters on its checkout page, and the Studere account identifier to link the subscription. Studere only checks whether the subscription is active and until when.",
      ],
    },
    {
      id: "cookies",
      heading: "5. Cookies and similar technologies",
      paragraphs: [
        "The application does not use tracking or third-party cookies. Clerk may issue the technical cookies required to maintain the authentication session. Your browser's storage is not used to track the User off-site.",
      ],
    },
    {
      id: "rights",
      heading: "6. User rights (ARCO)",
      paragraphs: [
        "Law N.º 18.331 grants the User the rights of access, rectification, cancellation (deletion) and opposition regarding their personal data. The User may exercise them by writing to [contact email], with proper identification.",
        "We will respond within the legal deadlines. If you believe your rights have been violated, you may file a complaint with the Uruguayan data protection authority (URCDP).",
      ],
    },
    {
      id: "retention",
      heading: "7. Data retention",
      paragraphs: [
        "Study data remains on the User's device until the User deletes it or clears browser data. Content sent for AI processing is kept only as long as needed to complete processing, and the server may keep the result for a short time (up to 24 hours for a transcription or a read programme, 2 hours for generated material and 1 hour for a Stude answer), identified only by a fingerprint of the content and with no account data, so the same content is not processed twice. Whiteboard photos and their text are not kept.",
        "Account data is kept while the account is active and removed when the User cancels it, in line with Clerk's retention periods.",
      ],
    },
    {
      id: "transfers",
      heading: "8. International transfers",
      paragraphs: [
        "Processors may operate outside Uruguay (for example, Clerk and the AI providers). Where the destination country does not have an adequate level of protection recognised by the URCDP, the transfer relies on contractual clauses with the processor, under article 23 of Law N.º 18.331.",
        "If you live in the European Union, the General Data Protection Regulation also grants you the rights to data portability and to restriction of processing, which you can exercise through the same channel.",
      ],
    },
    {
      id: "security",
      heading: "9. Security",
      paragraphs: [
        "We apply appropriate technical and organizational measures: encryption in transit (HTTPS), authentication token verification and data minimization. Because the primary data lives on the User's device, we recommend keeping the browser and operating system up to date.",
      ],
    },
    {
      id: "minors",
      heading: "10. Minors",
      paragraphs: [
        "If you are under 18, you may use Studere only with the supervision and authorization of a parent or legal guardian, as the Terms say. We do not ask for your age or your parents' details: that authorization stays between you.",
      ],
    },
    {
      id: "changes",
      heading: "11. Changes",
      paragraphs: [
        "This policy may be updated to reflect changes in the Service or in the law. Changes will be published on this page with the update date.",
      ],
    },
    {
      id: "contact",
      heading: "12. Contact",
      paragraphs: [
        "Privacy questions: [contact email]. Complaints: URCDP, urcdp.gub.uy.",
      ],
    },
  ],
};