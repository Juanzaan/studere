/**
 * Hand-written study material for the demo seed (see seed-data.ts).
 *
 * Real class content, not lorem ipsum: whoever opens the demo judges the
 * product by what a finished session looks like, so every summary, card
 * and question here is correct and specific to its topic.
 */

export type SeedTopic = {
  title: string;
  course: "Álgebra Lineal" | "Programación Avanzada" | "Base de Datos" | "Redes";
  templateId: "class-summary" | "exam-review";
  transcript: string[];
  summary: string;
  concepts: { term: string; description: string }[];
  flashcards: { question: string; answer: string }[];
  quiz: { question: string; options: string[]; correct: number; explanation: string }[];
  tasks: string[];
  map: { label: string; leaves: string[] }[];
};

export const SEED_TOPICS: SeedTopic[] = [
  {
    title: "Vectores y espacios vectoriales",
    course: "Álgebra Lineal",
    templateId: "class-summary",
    transcript: [
      "Arrancamos con la definición de espacio vectorial: un conjunto con dos operaciones, suma y producto por escalar, que cumplen diez axiomas.",
      "Ojo que no alcanza con que la suma esté definida. Tiene que ser cerrada: si sumo dos vectores del conjunto, el resultado tiene que quedar adentro.",
      "Ejemplo clásico: R2 con la suma componente a componente. Otro menos obvio: los polinomios de grado menor o igual a dos.",
      "Un subespacio es un subconjunto que es espacio vectorial por sí mismo. En la práctica se verifica con tres cosas: contiene al cero, es cerrado para la suma y para el producto por escalar.",
      "La recta y = 2x + 1 no es subespacio de R2. ¿Por qué? Porque no pasa por el origen.",
      "Para el parcial: combinación lineal, conjunto generador e independencia lineal. Eso lo vemos en detalle el jueves.",
    ],
    summary: `## Espacios vectoriales

Un **espacio vectorial** sobre un cuerpo K es un conjunto V con una suma y un producto por escalar que cumplen diez axiomas (asociatividad, conmutatividad, neutro, opuesto, distributivas, etc.). Lo que más se olvida en los ejercicios es la **clausura**: operar dentro de V tiene que dar algo en V.

### Subespacios

Para probar que W ⊆ V es subespacio alcanza con tres condiciones:

1. El vector nulo pertenece a W.
2. W es cerrado para la suma.
3. W es cerrado para el producto por escalar.

> **Examen:** una recta o un plano que no pasa por el origen nunca es subespacio. Es el contraejemplo que más se toma.

### Ejemplos vistos

- R², R³ y Rⁿ con las operaciones usuales.
- P₂, los polinomios de grado ≤ 2.
- Las matrices 2×2 con suma y producto por escalar entrada a entrada.

La próxima clase sigue con combinación lineal, conjunto generador e independencia lineal.`,
    concepts: [
      { term: "Espacio vectorial", description: "Conjunto con suma y producto por escalar que cumplen los diez axiomas, incluida la clausura de ambas operaciones." },
      { term: "Subespacio", description: "Subconjunto que contiene al cero y es cerrado para la suma y el producto por escalar." },
      { term: "Vector nulo", description: "Neutro de la suma. Si un subconjunto no lo contiene, no puede ser subespacio." },
      { term: "Clausura", description: "Operar con elementos del conjunto da un resultado que también pertenece al conjunto." },
      { term: "P₂", description: "Polinomios de grado menor o igual a dos: un espacio vectorial de dimensión 3 que no es Rⁿ." },
    ],
    flashcards: [
      { question: "¿Qué tres condiciones alcanzan para probar que W es subespacio de V?", answer: "Que 0 ∈ W, que W sea cerrado para la suma y que sea cerrado para el producto por escalar." },
      { question: "¿Por qué la recta y = 2x + 1 no es subespacio de R²?", answer: "Porque no contiene al vector nulo (0, 0): no pasa por el origen." },
      { question: "Dá un espacio vectorial que no sea Rⁿ.", answer: "P₂, los polinomios de grado ≤ 2, o las matrices 2×2 con las operaciones usuales." },
      { question: "¿Qué significa que una operación sea cerrada en V?", answer: "Que el resultado de operar elementos de V vuelve a estar en V." },
    ],
    quiz: [
      {
        question: "¿Cuál de estos conjuntos es un subespacio de R²?",
        options: ["La recta y = x + 1", "La recta y = 3x", "El primer cuadrante", "La circunferencia unitaria"],
        correct: 1,
        explanation: "y = 3x pasa por el origen y es cerrada para suma y producto por escalar. y = x + 1 no contiene al cero; el primer cuadrante no es cerrado para escalares negativos; la circunferencia no es cerrada para la suma.",
      },
      {
        question: "Si W no contiene al vector nulo, entonces W…",
        options: ["Puede ser subespacio si es cerrado para la suma", "No es subespacio", "Es subespacio de dimensión cero", "Depende del cuerpo"],
        correct: 1,
        explanation: "Todo subespacio contiene al cero, porque 0·w = 0 para cualquier w. Si falta el cero, ya no es subespacio, sin importar lo demás.",
      },
      {
        question: "¿Cuál es la dimensión de P₂?",
        options: ["2", "3", "4", "Infinita"],
        correct: 1,
        explanation: "Una base es {1, x, x²}: tres elementos, así que la dimensión es 3.",
      },
    ],
    tasks: ["Hacer los ejercicios 1 a 8 de la guía 2", "Traer dudas de subespacios a la consulta del jueves"],
    map: [
      { label: "Axiomas", leaves: ["Clausura", "Neutro y opuesto", "Distributivas"] },
      { label: "Subespacios", leaves: ["Contiene al 0", "Cerrado para + y ·"] },
      { label: "Ejemplos", leaves: ["Rⁿ", "P₂", "Matrices 2×2"] },
    ],
  },
  {
    title: "Transformaciones lineales",
    course: "Álgebra Lineal",
    templateId: "class-summary",
    transcript: [
      "Una transformación lineal es una función entre espacios vectoriales que respeta la suma y el producto por escalar.",
      "En una línea: T(au + bv) = aT(u) + bT(v). Si eso vale para todos los vectores y escalares, es lineal.",
      "Consecuencia inmediata: T del vector nulo es el vector nulo. Si no da cero, ni sigan, no es lineal.",
      "El núcleo son los vectores que van a parar al cero. La imagen, todo lo que la transformación alcanza.",
      "Y el teorema de la dimensión: dimensión del dominio igual a dimensión del núcleo más dimensión de la imagen.",
      "Toda transformación lineal entre espacios de dimensión finita se puede escribir como una matriz, fijando bases.",
    ],
    summary: `## Transformaciones lineales

Una función T: V → W es **lineal** si T(au + bv) = aT(u) + bT(v) para todo u, v y todo escalar a, b. Como consecuencia, T(0) = 0: es el primer chequeo rápido para descartar funciones que no lo son.

### Núcleo e imagen

- **Núcleo** Nu(T): los vectores de V que T manda al cero. Es subespacio de V.
- **Imagen** Im(T): los vectores de W que T alcanza. Es subespacio de W.

### Teorema de la dimensión

dim V = dim Nu(T) + dim Im(T)

Sirve para sacar una dimensión sabiendo la otra, y para decidir si T puede ser inyectiva (núcleo trivial) o sobreyectiva (imagen igual a W).

> **Tip:** fijadas bases en V y W, toda transformación lineal es multiplicar por una matriz. Las columnas son las imágenes de los vectores de la base.`,
    concepts: [
      { term: "Transformación lineal", description: "Función entre espacios vectoriales que conserva la suma y el producto por escalar." },
      { term: "Núcleo", description: "Conjunto de vectores del dominio cuya imagen es el vector nulo." },
      { term: "Imagen", description: "Conjunto de todos los valores que toma la transformación en el codominio." },
      { term: "Teorema de la dimensión", description: "La dimensión del dominio es la suma de las dimensiones del núcleo y de la imagen." },
      { term: "Matriz asociada", description: "Matriz cuyas columnas son las imágenes de la base del dominio, escritas en la base del codominio." },
    ],
    flashcards: [
      { question: "¿Cuál es el chequeo más rápido para descartar que T sea lineal?", answer: "Calcular T(0). Si no da el vector nulo, T no es lineal." },
      { question: "Enunciá el teorema de la dimensión.", answer: "dim V = dim Nu(T) + dim Im(T), para T: V → W con V de dimensión finita." },
      { question: "¿Cuándo es inyectiva una transformación lineal?", answer: "Cuando su núcleo es solo el vector nulo." },
      { question: "¿Cómo se arma la matriz asociada a T?", answer: "Se aplica T a cada vector de la base del dominio y se ponen los resultados, en coordenadas de la base del codominio, como columnas." },
    ],
    quiz: [
      {
        question: "¿Cuál de estas funciones de R en R es lineal?",
        options: ["f(x) = x + 2", "f(x) = x²", "f(x) = 5x", "f(x) = |x|"],
        correct: 2,
        explanation: "f(x) = 5x cumple f(ax + by) = af(x) + bf(y). x + 2 no manda el 0 al 0; x² y |x| no respetan la suma.",
      },
      {
        question: "T: R³ → R² tiene imagen de dimensión 2. ¿Qué dimensión tiene el núcleo?",
        options: ["0", "1", "2", "3"],
        correct: 1,
        explanation: "Por el teorema de la dimensión: 3 = dim Nu(T) + 2, así que dim Nu(T) = 1.",
      },
      {
        question: "Una transformación lineal de R³ en R² puede ser inyectiva.",
        options: ["Verdadero", "Falso"],
        correct: 1,
        explanation: "La imagen tiene dimensión a lo sumo 2, así que el núcleo tiene dimensión al menos 1: no puede ser inyectiva.",
      },
    ],
    tasks: ["Calcular núcleo e imagen de los ejercicios 3 y 5 de la guía 3", "Repasar cómo armar la matriz asociada en otra base"],
    map: [
      { label: "Definición", leaves: ["Respeta suma", "Respeta escalares", "T(0) = 0"] },
      { label: "Subespacios", leaves: ["Núcleo", "Imagen"] },
      { label: "Resultados", leaves: ["Teorema de la dimensión", "Matriz asociada"] },
    ],
  },
  {
    title: "Autovalores y autovectores",
    course: "Álgebra Lineal",
    templateId: "exam-review",
    transcript: [
      "Repaso para el parcial. Un autovector de A es un vector no nulo que A solo estira o encoge, sin cambiarle la dirección.",
      "Av = λv. El escalar λ es el autovalor. Fíjense que v tiene que ser distinto de cero, si no cualquier λ serviría.",
      "Los autovalores salen del polinomio característico: determinante de A menos lambda por la identidad, igual a cero.",
      "Para cada autovalor, los autovectores son el núcleo de A − λI, sacando el cero.",
      "Si una matriz n por n tiene n autovectores linealmente independientes, es diagonalizable: A = PDP a la menos uno.",
      "Caso típico de examen: autovalores distintos garantizan diagonalizable. Autovalores repetidos, hay que mirar las multiplicidades.",
    ],
    summary: `## Autovalores y autovectores (repaso)

Un **autovector** de A es un vector v ≠ 0 tal que Av = λv; el escalar λ es su **autovalor**. Geométricamente, A no cambia la dirección de v, solo lo escala.

### Cómo calcularlos

1. Resolver det(A − λI) = 0 (polinomio característico) para obtener los autovalores.
2. Para cada λ, resolver (A − λI)v = 0. Las soluciones no nulas son sus autovectores.

### Diagonalización

A (n×n) es **diagonalizable** si tiene n autovectores linealmente independientes. Entonces A = PDP⁻¹, con los autovectores como columnas de P y los autovalores en la diagonal de D.

> **Examen:** n autovalores distintos ⇒ diagonalizable. Con autovalores repetidos hay que comparar la multiplicidad algebraica con la geométrica: si alguna es menor, no se puede diagonalizar.`,
    concepts: [
      { term: "Autovalor", description: "Escalar λ para el que existe un vector no nulo v con Av = λv." },
      { term: "Autovector", description: "Vector no nulo cuya dirección no cambia al aplicarle la matriz." },
      { term: "Polinomio característico", description: "det(A − λI); sus raíces son los autovalores de A." },
      { term: "Diagonalización", description: "Escribir A = PDP⁻¹ con D diagonal; requiere n autovectores independientes." },
      { term: "Multiplicidad geométrica", description: "Dimensión del autoespacio de λ; si es menor que la algebraica, A no es diagonalizable." },
    ],
    flashcards: [
      { question: "¿Por qué un autovector no puede ser el vector nulo?", answer: "Porque A·0 = λ·0 vale para cualquier λ, así que no definiría ningún autovalor." },
      { question: "¿Cómo se obtienen los autovalores de A?", answer: "Resolviendo det(A − λI) = 0." },
      { question: "¿Qué condición garantiza que A sea diagonalizable?", answer: "Tener n autovalores distintos (condición suficiente) o, en general, n autovectores linealmente independientes." },
      { question: "En A = PDP⁻¹, ¿qué hay en P y en D?", answer: "P tiene los autovectores como columnas; D tiene los autovalores correspondientes en la diagonal." },
    ],
    quiz: [
      {
        question: "Los autovalores de una matriz triangular son…",
        options: ["Siempre 0 y 1", "Los elementos de la diagonal", "La suma de cada fila", "No se pueden calcular sin el polinomio"],
        correct: 1,
        explanation: "det(A − λI) de una triangular es el producto de (aᵢᵢ − λ), así que los autovalores son los elementos de la diagonal.",
      },
      {
        question: "Una matriz 3×3 con autovalores 1, 2 y 5 es…",
        options: ["Diagonalizable", "No diagonalizable", "Singular", "No se puede saber"],
        correct: 0,
        explanation: "Tres autovalores distintos dan tres autovectores independientes, así que es diagonalizable. No es singular porque ningún autovalor es 0.",
      },
      {
        question: "Si 0 es autovalor de A, entonces A…",
        options: ["Es la identidad", "No es inversible", "Es diagonal", "Es simétrica"],
        correct: 1,
        explanation: "0 autovalor significa que existe v ≠ 0 con Av = 0: el núcleo no es trivial y A no es inversible.",
      },
    ],
    tasks: ["Resolver el parcial de 2024 completo", "Practicar diagonalización con autovalores repetidos"],
    map: [
      { label: "Definición", leaves: ["Av = λv", "v ≠ 0"] },
      { label: "Cálculo", leaves: ["det(A − λI) = 0", "Núcleo de A − λI"] },
      { label: "Diagonalización", leaves: ["A = PDP⁻¹", "Multiplicidades"] },
    ],
  },
  {
    title: "POO en Java: herencia y polimorfismo",
    course: "Programación Avanzada",
    templateId: "class-summary",
    transcript: [
      "Herencia: una clase extiende a otra y hereda sus atributos y métodos. En Java es simple, una sola superclase con extends.",
      "Si necesitan comportamiento de varias fuentes, para eso están las interfaces: una clase puede implementar muchas.",
      "Polimorfismo: una variable de tipo Animal puede apuntar a un Perro, y al llamar hablar() se ejecuta el método del Perro.",
      "Eso se resuelve en tiempo de ejecución. Se llama despacho dinámico.",
      "Sobrecarga no es lo mismo que sobrescritura. Sobrecarga es mismo nombre con distintos parámetros, y se resuelve al compilar.",
      "Consejo de diseño: preferir composición sobre herencia cuando la relación no es claramente es-un.",
    ],
    summary: `## Herencia y polimorfismo en Java

**Herencia**: con \`extends\`, una subclase hereda los atributos y métodos no privados de su superclase. Java admite una sola superclase; para combinar comportamientos se usan **interfaces** (\`implements\`, varias a la vez).

### Polimorfismo

Una referencia del tipo de la superclase puede apuntar a un objeto de cualquier subclase:

\`\`\`java
Animal a = new Perro();
a.hablar(); // ejecuta Perro.hablar()
\`\`\`

El método concreto se elige en **tiempo de ejecución** (despacho dinámico) según el tipo real del objeto.

### Sobrescritura vs. sobrecarga

- **Sobrescritura** (\`@Override\`): misma firma en la subclase; se resuelve en ejecución.
- **Sobrecarga**: mismo nombre, distintos parámetros; se resuelve al compilar.

> **Consejo:** si la relación no es claramente "es un", preferí composición antes que herencia.`,
    concepts: [
      { term: "Herencia", description: "Mecanismo por el que una subclase reutiliza y extiende atributos y métodos de su superclase." },
      { term: "Interfaz", description: "Contrato de métodos que una clase se compromete a implementar; una clase puede implementar varias." },
      { term: "Polimorfismo", description: "Una referencia de un tipo general puede apuntar a objetos de distintos subtipos con comportamiento propio." },
      { term: "Despacho dinámico", description: "Elección en tiempo de ejecución del método sobrescrito según el tipo real del objeto." },
      { term: "Composición", description: "Reutilizar comportamiento conteniendo otro objeto en lugar de heredar de él." },
    ],
    flashcards: [
      { question: "¿De cuántas clases puede heredar una clase en Java?", answer: "De una sola (con extends). Puede implementar varias interfaces." },
      { question: "¿Cuál es la diferencia entre sobrecarga y sobrescritura?", answer: "Sobrecarga: mismo nombre, distintos parámetros, se resuelve al compilar. Sobrescritura: misma firma en la subclase, se resuelve en ejecución." },
      { question: "Animal a = new Perro(); a.hablar(); ¿qué método se ejecuta?", answer: "Perro.hablar(), por despacho dinámico: cuenta el tipo real del objeto, no el de la variable." },
      { question: "¿Cuándo conviene composición en vez de herencia?", answer: "Cuando la relación no es claramente \"es un\", o cuando se quiere cambiar el comportamiento sin atarse a una jerarquía." },
    ],
    quiz: [
      {
        question: "¿Qué palabra clave usa una clase para implementar una interfaz?",
        options: ["extends", "implements", "inherits", "interface"],
        correct: 1,
        explanation: "Se usa implements. extends es para heredar de una clase (o para que una interfaz extienda otra).",
      },
      {
        question: "El polimorfismo con métodos sobrescritos se resuelve…",
        options: ["Al compilar", "En tiempo de ejecución", "Al cargar la clase", "Nunca: Java no tiene polimorfismo"],
        correct: 1,
        explanation: "Es despacho dinámico: la JVM elige el método según el tipo real del objeto al momento de la llamada.",
      },
      {
        question: "¿Cuál de estos es un caso de sobrecarga?",
        options: ["toString() en una subclase", "sumar(int, int) y sumar(double, double)", "Un método abstracto", "Un constructor privado"],
        correct: 1,
        explanation: "Mismo nombre con parámetros distintos es sobrecarga. toString() en una subclase es sobrescritura.",
      },
    ],
    tasks: ["Terminar el TP de la jerarquía de figuras", "Refactorizar la clase Empleado usando composición"],
    map: [
      { label: "Herencia", leaves: ["extends", "Una superclase", "Interfaces"] },
      { label: "Polimorfismo", leaves: ["Despacho dinámico", "@Override"] },
      { label: "Diseño", leaves: ["Sobrecarga vs. sobrescritura", "Composición"] },
    ],
  },
  {
    title: "Normalización de bases de datos",
    course: "Base de Datos",
    templateId: "class-summary",
    transcript: [
      "Normalizar es organizar las tablas para evitar redundancia y las anomalías de inserción, borrado y actualización.",
      "Primera forma normal: valores atómicos. Nada de una columna teléfonos con tres números separados por coma.",
      "Segunda forma normal: estar en 1FN y que ningún atributo no clave dependa de una parte de la clave. Esto importa cuando la clave es compuesta.",
      "Tercera forma normal: además, que no haya dependencias transitivas. Si código postal determina ciudad, ciudad no va en la tabla de clientes.",
      "Boyce-Codd es una versión más estricta de la tercera: todo determinante tiene que ser superclave.",
      "En la práctica, la mayoría de los sistemas apuntan a tercera forma normal y desnormalizan a propósito donde hace falta rendimiento.",
    ],
    summary: `## Normalización

Normalizar reduce la **redundancia** y evita las anomalías de inserción, borrado y actualización, separando los datos en tablas según sus dependencias funcionales.

| Forma | Condición |
|---|---|
| 1FN | Todos los valores son atómicos, sin grupos repetidos |
| 2FN | 1FN y ningún atributo no clave depende de *parte* de una clave compuesta |
| 3FN | 2FN y sin dependencias transitivas entre atributos no clave |
| FNBC | Todo determinante es superclave |

### Ejemplo de la clase

En \`Cliente(id, nombre, codigo_postal, ciudad)\`, \`codigo_postal → ciudad\` es una dependencia transitiva: la ciudad se mueve a una tabla \`CodigoPostal(codigo_postal, ciudad)\`.

> **Importante:** la mayoría de los sistemas llega a 3FN y desnormaliza a propósito donde el rendimiento lo justifica.`,
    concepts: [
      { term: "Dependencia funcional", description: "A → B: conocer el valor de A determina un único valor de B." },
      { term: "1FN", description: "Todos los atributos tienen valores atómicos, sin listas ni grupos repetidos." },
      { term: "2FN", description: "Ningún atributo no clave depende solo de una parte de una clave compuesta." },
      { term: "3FN", description: "No hay dependencias transitivas: los atributos no clave dependen solo de la clave." },
      { term: "Anomalía de actualización", description: "Inconsistencia que aparece al modificar un dato repetido en varias filas." },
    ],
    flashcards: [
      { question: "¿Qué exige la primera forma normal?", answer: "Valores atómicos: cada celda tiene un solo valor, sin listas ni grupos repetidos." },
      { question: "¿Cuándo puede violarse la 2FN?", answer: "Solo con claves compuestas, cuando un atributo no clave depende de una parte de la clave." },
      { question: "Dá un ejemplo de dependencia transitiva.", answer: "En Cliente(id, codigo_postal, ciudad): id → codigo_postal → ciudad." },
      { question: "¿Por qué a veces se desnormaliza?", answer: "Para ahorrar joins en consultas muy frecuentes, aceptando redundancia controlada a cambio de rendimiento." },
    ],
    quiz: [
      {
        question: "Una columna \"telefonos\" con \"099123, 098456\" viola…",
        options: ["1FN", "2FN", "3FN", "Ninguna"],
        correct: 0,
        explanation: "Guarda varios valores en una celda: no es atómica, así que viola la primera forma normal.",
      },
      {
        question: "Una tabla con clave simple (de un solo atributo) en 1FN…",
        options: ["Siempre está en 2FN", "Nunca está en 2FN", "Siempre está en 3FN", "No puede tener dependencias"],
        correct: 0,
        explanation: "La 2FN trata dependencias de una parte de la clave; si la clave tiene un solo atributo, no hay partes, así que está en 2FN automáticamente.",
      },
      {
        question: "¿Qué forma normal elimina las dependencias transitivas?",
        options: ["1FN", "2FN", "3FN", "Ninguna"],
        correct: 2,
        explanation: "La tercera forma normal exige que los atributos no clave dependan solo de la clave, sin pasar por otro atributo no clave.",
      },
    ],
    tasks: ["Normalizar hasta 3FN el esquema del TP de la biblioteca", "Leer el apunte de FNBC"],
    map: [
      { label: "Objetivo", leaves: ["Menos redundancia", "Sin anomalías"] },
      { label: "Formas normales", leaves: ["1FN", "2FN", "3FN", "FNBC"] },
      { label: "Práctica", leaves: ["Dependencias funcionales", "Desnormalizar a propósito"] },
    ],
  },
  {
    title: "SQL avanzado: joins y subconsultas",
    course: "Base de Datos",
    templateId: "exam-review",
    transcript: [
      "INNER JOIN devuelve solo las filas que tienen pareja en las dos tablas.",
      "LEFT JOIN devuelve todas las filas de la izquierda, con NULL donde no hay pareja a la derecha. Útil para encontrar lo que falta.",
      "Ejemplo: clientes sin pedidos. LEFT JOIN pedidos y filtrar donde pedidos.id IS NULL.",
      "Subconsulta correlacionada: la de adentro usa columnas de la de afuera, y se evalúa por cada fila.",
      "WHERE filtra filas antes de agrupar. HAVING filtra grupos después del GROUP BY. Es la pregunta que más se equivocan.",
      "Y cuidado con NOT IN si la subconsulta puede devolver NULL: no devuelve nada. Mejor NOT EXISTS.",
    ],
    summary: `## Joins y subconsultas (repaso)

### Joins

- **INNER JOIN**: solo las filas con coincidencia en ambas tablas.
- **LEFT JOIN**: todas las filas de la izquierda; columnas de la derecha en NULL si no hay coincidencia.

\`\`\`sql
-- Clientes que nunca hicieron un pedido
SELECT c.nombre
FROM clientes c
LEFT JOIN pedidos p ON p.cliente_id = c.id
WHERE p.id IS NULL;
\`\`\`

### Subconsultas

Una subconsulta **correlacionada** referencia columnas de la consulta externa y se evalúa por cada fila.

### WHERE vs. HAVING

WHERE filtra filas *antes* del GROUP BY; HAVING filtra grupos *después*, y puede usar agregados como COUNT o SUM.

> **Atención:** \`NOT IN\` con una subconsulta que devuelve algún NULL no devuelve ninguna fila. Usá \`NOT EXISTS\`.`,
    concepts: [
      { term: "INNER JOIN", description: "Combina filas de dos tablas solo cuando la condición de unión se cumple en ambas." },
      { term: "LEFT JOIN", description: "Conserva todas las filas de la tabla izquierda y completa con NULL lo que no tiene pareja." },
      { term: "Subconsulta correlacionada", description: "Subconsulta que usa columnas de la consulta externa y se evalúa fila por fila." },
      { term: "HAVING", description: "Filtro sobre grupos ya formados por GROUP BY; admite funciones de agregación." },
      { term: "NOT EXISTS", description: "Alternativa segura a NOT IN cuando la subconsulta puede devolver NULL." },
    ],
    flashcards: [
      { question: "¿Cómo encontrás clientes sin pedidos?", answer: "LEFT JOIN de clientes con pedidos y WHERE pedidos.id IS NULL (o con NOT EXISTS)." },
      { question: "¿Cuál es la diferencia entre WHERE y HAVING?", answer: "WHERE filtra filas antes de agrupar; HAVING filtra grupos después del GROUP BY." },
      { question: "¿Por qué NOT IN puede no devolver nada?", answer: "Si la subconsulta devuelve un NULL, la comparación da desconocido para todas las filas." },
      { question: "¿Qué es una subconsulta correlacionada?", answer: "Una subconsulta que referencia columnas de la consulta externa, evaluada una vez por fila." },
    ],
    quiz: [
      {
        question: "¿Qué cláusula filtra por COUNT(*) > 3 después de agrupar?",
        options: ["WHERE", "HAVING", "ORDER BY", "ON"],
        correct: 1,
        explanation: "Los agregados se filtran con HAVING, que actúa sobre los grupos. WHERE se evalúa antes de que existan los grupos.",
      },
      {
        question: "Tabla A con 5 filas, B con 3; 2 filas de A tienen pareja en B (una cada una). ¿Cuántas filas da A LEFT JOIN B?",
        options: ["2", "3", "5", "8"],
        correct: 2,
        explanation: "LEFT JOIN conserva las 5 filas de A: 2 con datos de B y 3 con NULL.",
      },
      {
        question: "¿Qué conviene usar si la subconsulta puede devolver NULL?",
        options: ["NOT IN", "NOT EXISTS", "IN", "DISTINCT"],
        correct: 1,
        explanation: "NOT EXISTS solo mira si hay filas, así que un NULL no anula el resultado como pasa con NOT IN.",
      },
    ],
    tasks: ["Resolver la guía de consultas 4 sobre la base de ventas", "Reescribir con NOT EXISTS las consultas del TP que usan NOT IN"],
    map: [
      { label: "Joins", leaves: ["INNER", "LEFT", "Anti-join con IS NULL"] },
      { label: "Subconsultas", leaves: ["Correlacionadas", "NOT EXISTS"] },
      { label: "Agregación", leaves: ["GROUP BY", "WHERE vs. HAVING"] },
    ],
  },
  {
    title: "Modelo OSI y TCP/IP",
    course: "Redes",
    templateId: "class-summary",
    transcript: [
      "El modelo OSI tiene siete capas: física, enlace, red, transporte, sesión, presentación y aplicación.",
      "TCP/IP, que es lo que se usa de verdad, las agrupa en cuatro: acceso a la red, internet, transporte y aplicación.",
      "Cada capa agrega su encabezado. Eso es encapsulamiento: un segmento TCP va dentro de un paquete IP, que va dentro de una trama Ethernet.",
      "En transporte tenemos TCP, orientado a conexión y confiable, y UDP, sin conexión y más liviano.",
      "Para streaming o juegos se usa UDP: prefieren perder un paquete a esperarlo.",
      "IP en la capa de red no garantiza nada: ni entrega ni orden. La confiabilidad la pone TCP.",
    ],
    summary: `## Modelo OSI y TCP/IP

El **modelo OSI** divide la comunicación en siete capas: física, enlace, red, transporte, sesión, presentación y aplicación. **TCP/IP**, el que se usa en la práctica, las agrupa en cuatro: acceso a la red, internet, transporte y aplicación.

### Encapsulamiento

Cada capa agrega su encabezado a los datos de la capa superior:

dato de aplicación → **segmento** TCP → **paquete** IP → **trama** Ethernet

### TCP vs. UDP

| | TCP | UDP |
|---|---|---|
| Conexión | Sí (handshake de 3 pasos) | No |
| Entrega y orden | Garantizados | No garantizados |
| Uso típico | Web, correo, archivos | Streaming, VoIP, juegos |

> **Examen:** IP no garantiza entrega ni orden; esa confiabilidad la agrega TCP en la capa de transporte.`,
    concepts: [
      { term: "Modelo OSI", description: "Modelo de referencia de siete capas para describir la comunicación en red." },
      { term: "Encapsulamiento", description: "Cada capa envuelve los datos de la superior agregando su propio encabezado." },
      { term: "TCP", description: "Protocolo de transporte orientado a conexión que garantiza entrega y orden." },
      { term: "UDP", description: "Protocolo de transporte sin conexión, sin garantías, con menos sobrecarga." },
      { term: "IP", description: "Protocolo de la capa de red que direcciona y enruta paquetes, sin garantizar entrega." },
    ],
    flashcards: [
      { question: "Nombrá las siete capas del modelo OSI, de abajo hacia arriba.", answer: "Física, enlace, red, transporte, sesión, presentación y aplicación." },
      { question: "¿Cómo se llama la unidad de datos en las capas de transporte, red y enlace?", answer: "Segmento (TCP), paquete (IP) y trama (enlace)." },
      { question: "¿Por qué un juego online usa UDP?", answer: "Porque un dato viejo no sirve: es mejor perder un paquete que esperar su retransmisión." },
      { question: "¿Qué capa garantiza la entrega en TCP/IP?", answer: "La de transporte, cuando se usa TCP. IP no garantiza entrega ni orden." },
    ],
    quiz: [
      {
        question: "¿En qué capa del modelo OSI funciona IP?",
        options: ["Enlace", "Red", "Transporte", "Aplicación"],
        correct: 1,
        explanation: "IP direcciona y enruta paquetes entre redes: es la capa 3, red.",
      },
      {
        question: "¿Cuál es orientado a conexión?",
        options: ["UDP", "IP", "TCP", "Ethernet"],
        correct: 2,
        explanation: "TCP establece una conexión con el handshake de tres pasos antes de enviar datos.",
      },
      {
        question: "¿Cuántas capas tiene el modelo TCP/IP?",
        options: ["4", "5", "7", "3"],
        correct: 0,
        explanation: "Acceso a la red, internet, transporte y aplicación. El modelo de siete capas es OSI.",
      },
    ],
    tasks: ["Capturar tráfico con Wireshark e identificar cada encabezado", "Repasar el handshake de 3 pasos"],
    map: [
      { label: "Modelos", leaves: ["OSI: 7 capas", "TCP/IP: 4 capas"] },
      { label: "Encapsulamiento", leaves: ["Segmento", "Paquete", "Trama"] },
      { label: "Transporte", leaves: ["TCP", "UDP"] },
    ],
  },
];

/**
 * Programmes for two of the demo subjects, so the materia pages have weeks,
 * topics, statuses and a bibliography to show. Weeks are placed relative to
 * the current week (`week: 0` starts this Monday) when seeding; each class
 * listed under `classes` is dated in its week and tagged with its topics.
 */
export type SeedMateria = {
  course: SeedTopic["course"];
  weeks: { week: number; label?: string; topics: string[]; noClass?: boolean }[];
  classes: { title: string; week: number; topics: string[] }[];
  bibliography: string[];
};

export const SEED_MATERIAS: SeedMateria[] = [
  {
    course: "Álgebra Lineal",
    weeks: [
      { week: -5, topics: ["Matrices y operaciones"] },
      { week: -4, topics: ["Sistemas de ecuaciones lineales", "Eliminación gaussiana"] },
      { week: -3, label: "Feriado", topics: ["Determinantes"], noClass: true },
      { week: -2, topics: ["Espacios vectoriales", "Bases y dimensión"] },
      { week: -1, topics: ["Transformaciones lineales", "Núcleo e imagen"] },
      { week: 0, topics: ["Autovalores y autovectores"] },
      { week: 1, topics: ["Diagonalización"] },
      { week: 2, label: "Repaso para el parcial", topics: ["Producto interno"] },
    ],
    classes: [
      { title: "Vectores y espacios vectoriales", week: -2, topics: ["Espacios vectoriales", "Bases y dimensión"] },
      { title: "Transformaciones lineales", week: -1, topics: ["Transformaciones lineales", "Núcleo e imagen"] },
      { title: "Autovalores y autovectores", week: 0, topics: ["Autovalores y autovectores"] },
    ],
    bibliography: [
      "Grossman, S. Álgebra lineal. McGraw-Hill, 2012.",
      "Strang, G. Introduction to Linear Algebra. Wellesley-Cambridge Press, 2016.",
    ],
  },
  {
    course: "Base de Datos",
    weeks: [
      { week: -3, label: "Modelo relacional", topics: ["Modelo entidad-relación", "Claves y restricciones"] },
      { week: -2, topics: ["Álgebra relacional"] },
      { week: -1, topics: ["Dependencias funcionales", "Formas normales"] },
      { week: 0, topics: ["Joins", "Subconsultas"] },
      { week: 1, topics: ["Transacciones e índices"] },
    ],
    classes: [
      { title: "Normalización de bases de datos", week: -1, topics: ["Dependencias funcionales", "Formas normales"] },
      { title: "SQL avanzado: joins y subconsultas", week: 0, topics: ["Joins", "Subconsultas"] },
    ],
    bibliography: ["Elmasri, R. y Navathe, S. Fundamentos de sistemas de bases de datos. Pearson, 2007."],
  },
];
