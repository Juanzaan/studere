import type { LegalDoc } from "./types";

export const privacyEs: LegalDoc = {
  lang: "es",
  title: "Política de Privacidad",
  updatedLabel: "Última actualización",
  updated: "2026-12-05",
  intro:
    "Esta Política explica qué datos se tratan al usar Studere, dónde se guardan, con quién se comparten y qué derechos tenés. Se rige por la Ley N.º 18.331 de Protección de Datos Personales de Uruguay, su Decreto Reglamentario 414/009 y las normas complementarias.",
  sections: [
    {
      id: "controller",
      heading: "1. Responsable del tratamiento",
      paragraphs: [
        "El responsable del tratamiento es Juan Pablo Zanolli, con domicilio en Maldonado, Uruguay, y contacto en [email de contacto].",
      ],
    },
    {
      id: "data-processed",
      heading: "2. Qué datos se tratan",
      paragraphs: ["Tratamos las siguientes categorías de datos:"],
      list: [
        "Datos de cuenta: email, nombre y método de autenticación, provistos a través de Clerk.",
        "Contenido de estudio: grabaciones de audio, transcripciones, notas e imágenes que el Usuario sube, procesadas transitoriamente para generar el material de estudio.",
        "Estadísticas de estudio: intentos de quizzes y flashcards, almacenados únicamente en el dispositivo del Usuario.",
        "Datos de pago: se procesan exclusivamente a través del procesador de pagos; no recibimos ni almacenamos datos de tarjetas.",
      ],
      afterList: [
        "No utilizamos analytics de terceros, ni píxeles de seguimiento, ni vendemos ni compartimos datos personales con fines publicitarios. Studere no usa el contenido del Usuario para entrenar modelos de IA.",
        "Registros técnicos: el servidor guarda registros de errores sin contenido de las clases, solo el tiempo necesario para operar y proteger el Servicio.",
      ],
    },
    {
      id: "storage",
      heading: "3. Dónde se guardan los datos",
      paragraphs: [
        "La aplicación es local-first: los datos de estudio se guardan en el almacenamiento de tu navegador, en el dispositivo del Usuario, y no se suben a servidores de Studere, salvo lo necesario para el procesamiento con IA.",
        "El audio, la transcripción, las imágenes y, si la clase pertenece a una materia con programa, los títulos de sus temas se envían de forma transitoria a proveedores de IA de terceros (un modelo de lenguaje y, si se sube audio, un servicio de transcripción) para su procesamiento y no se almacenan de forma persistente como parte del Servicio.",
        "El programa de una materia que el Usuario sube (texto pegado, PDF, CSV o fotos) se envía al proveedor de IA para que lo lea. El resultado (semanas, temas y bibliografía) se guarda en el servidor por un tiempo corto, identificado solo por una huella (hash) del contenido y sin datos de la cuenta, de modo que, si otro Usuario sube el mismo programa, recibe ese resultado sin procesarlo de nuevo. El programa revisado se guarda en el almacenamiento de tu navegador.",
        "Los datos de la cuenta se gestionan por Clerk, que actúa como encargado del tratamiento.",
      ],
    },
    {
      id: "processors",
      heading: "4. Encargados del tratamiento",
      paragraphs: ["Utilizamos los siguientes encargados:"],
      list: [
        "Clerk (autenticación y datos de cuenta).",
        "AgentRouter (agentrouter.org), un intermediario que envía cada pedido a un modelo de lenguaje de terceros (generación de contenido, lectura de fotos y de programas de materias, y el chat con Stude), y [proveedor de transcripción, a definir] (transcripción de audio). El proveedor del modelo trata el contenido según sus propias condiciones; elegimos modelos cuyos proveedores declaran no usar el contenido enviado por API para entrenar.",
        "Upstash (contadores de uso diario por cuenta y por dirección IP, sin contenido de las clases).",
        "Polar Software, Inc. (polar.sh), que vende la suscripción como comerciante registrado: recibe el email, el país y los datos de pago que el Usuario ingresa en su página de pago, y el identificador de la cuenta de Studere para asociar la suscripción. Studere solo consulta si la suscripción está activa y hasta cuándo.",
      ],
    },
    {
      id: "cookies",
      heading: "5. Cookies y tecnologías similares",
      paragraphs: [
        "La aplicación no utiliza cookies de seguimiento ni de terceros. Clerk puede emitir cookies técnicas necesarias para mantener la sesión de autenticación. El almacenamiento de tu navegador no se utiliza para rastrear al Usuario fuera del sitio.",
      ],
    },
    {
      id: "rights",
      heading: "6. Derechos del Usuario (ARCO)",
      paragraphs: [
        "La Ley N.º 18.331 reconoce al Usuario los derechos de acceso, rectificación, cancelación (supresión) y oposición respecto de sus datos personales. El Usuario puede ejercerlos escribiendo a [email de contacto], identificándose debidamente.",
        "Responderemos dentro de los plazos legales. Si considerás que el tratamiento vulnera tus derechos, podés presentar una denuncia ante la Unidad Reguladora y de Control de Datos Personales (URCDP).",
      ],
    },
    {
      id: "retention",
      heading: "7. Conservación de los datos",
      paragraphs: [
        "Los datos de estudio permanecen en el dispositivo del Usuario hasta que este los elimine o borre los datos del navegador. El contenido enviado para procesamiento con IA se conserva solo el tiempo necesario para completar el procesamiento, y el servidor puede guardar por un tiempo corto el resultado (hasta 24 horas una transcripción o un programa leído, 2 horas un material generado y 1 hora una respuesta de Stude), identificado solo por una huella del contenido y sin datos de la cuenta, para no procesar dos veces lo mismo. Las fotos del pizarrón y su texto no se guardan.",
        "Los datos de cuenta se conservan mientras la cuenta esté activa y se eliminan cuando el Usuario la cancela, conforme a los plazos de Clerk.",
      ],
    },
    {
      id: "transfers",
      heading: "8. Transferencias internacionales",
      paragraphs: [
        "Los encargados del tratamiento pueden operar fuera de Uruguay (por ejemplo, Clerk y los proveedores de IA). Cuando el país de destino no tiene un nivel adecuado de protección reconocido por la URCDP, la transferencia se ampara en cláusulas contractuales con el encargado, conforme al artículo 23 de la Ley N.º 18.331.",
        "Si residís en la Unión Europea, el Reglamento General de Protección de Datos te reconoce además los derechos de portabilidad y de limitación del tratamiento, que podés ejercer por el mismo medio.",
      ],
    },
    {
      id: "security",
      heading: "9. Seguridad",
      paragraphs: [
        "Aplicamos medidas técnicas y organizativas apropiadas: cifrado en tránsito (HTTPS), verificación de tokens de autenticación y minimización de datos. Dado que los datos principales viven en el dispositivo del Usuario, recomendamos mantener el navegador y el sistema operativo actualizados.",
      ],
    },
    {
      id: "minors",
      heading: "10. Menores",
      paragraphs: [
        "Si tenés menos de 18 años, podés usar Studere solo con la supervisión y la autorización de tu padre, madre o tutor legal, igual que dicen los Términos. No pedimos tu edad ni datos de tus padres: esa autorización queda entre ustedes.",
      ],
    },
    {
      id: "changes",
      heading: "11. Modificaciones",
      paragraphs: [
        "Esta Política puede actualizarse para reflejar cambios en el Servicio o en la normativa. Los cambios se publicarán en esta página con la fecha de actualización.",
      ],
    },
    {
      id: "contact",
      heading: "12. Contacto",
      paragraphs: [
        "Consultas sobre privacidad: [email de contacto]. Reclamos: URCDP, urcdp.gub.uy.",
      ],
    },
  ],
};