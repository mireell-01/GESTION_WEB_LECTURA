import Link from 'next/link';
import type { ReactNode } from 'react';

import { Tarjeta } from '@lectoaventura/ui';

/**
 * Política de privacidad (Ley N.º 29733 y su reglamento), en palabras sencillas.
 * Describe solo lo que la app hace de verdad; si cambia algo de lo que se guarda, hay que cambiar este texto
 * y la versión (VERSION_POLITICA_VIGENTE en apps/api/src/modules/iam/domain/entities/consentimiento.ts).
 */
export const VERSION_POLITICA = '2026-09';

/** Quién responde por los datos y a dónde escribir: se configuran al publicar la web. */
const RESPONSABLE = process.env.NEXT_PUBLIC_RESPONSABLE_DATOS?.trim();
const CORREO_PRIVACIDAD = process.env.NEXT_PUBLIC_CORREO_PRIVACIDAD?.trim();

function Seccion({ emoji, titulo, children }: { emoji: string; titulo: string; children: ReactNode }) {
  return (
    <section className="politica__seccion">
      <h2>
        <span aria-hidden="true">{emoji}</span> {titulo}
      </h2>
      {children}
    </section>
  );
}

export function PoliticaPrivacidad() {
  return (
    <Tarjeta titulo="Política de privacidad" nivel={1} className="politica">
      <p className="texto-suave">
        Versión {VERSION_POLITICA}. La escribimos para que cualquier familia la entienda. Si algo no queda claro, pregúntanos.
      </p>

      <Seccion emoji="🏫" titulo="¿Quién cuida los datos?">
        <p>
          {RESPONSABLE ? (
            <>
              <b>{RESPONSABLE}</b> es responsable de los datos que se guardan en LectoAventura.
            </>
          ) : (
            <>El equipo de LectoAventura es responsable de los datos que se guardan en la plataforma.</>
          )}
          {CORREO_PRIVACIDAD ? (
            <>
              {' '}
              Para cualquier consulta sobre tus datos escribe a <a href={`mailto:${CORREO_PRIVACIDAD}`}>{CORREO_PRIVACIDAD}</a>.
            </>
          ) : null}
        </p>
      </Seccion>

      <Seccion emoji="📝" titulo="¿Qué datos guardamos?">
        <p>
          <b>De las personas adultas</b> (docentes y familias): nombre, correo y contraseña cifrada (nadie puede leerla, ni
          nosotros). Si entras con Google, solo guardamos el identificador de tu cuenta de Google, tu nombre y tu correo.
        </p>
        <p>
          <b>De las niñas y niños:</b> un alias (un apodo, sin apellidos), mes y año de nacimiento, el avatar que eligen y un PIN
          cifrado. <b>Nunca</b> pedimos apellidos, documento de identidad, fotos, correo ni dirección.
        </p>
        <p>
          <b>Lo que hacen al leer:</b> qué lecturas hicieron, sus respuestas, su avance en cada habilidad de lectura, sus puntos,
          insignias y recompensas, y los mensajitos que les envía su docente.
        </p>
        <p>
          <b>El asistente de lectura:</b> los mensajes que escriben se guardan <b>30 días</b> y luego se borran solos.
        </p>
        <p>
          <b>El registro de seguridad:</b> anota quién hizo qué y cuándo (por ejemplo, quién creó un perfil), con la dirección de
          internet desde donde se hizo. Se guarda <b>2 años</b> y luego se borra.
        </p>
      </Seccion>

      <Seccion emoji="🎯" titulo="¿Para qué los usamos?">
        <ul>
          <li>Para recomendar a cada niña y niño lecturas de su nivel.</li>
          <li>Para que su familia y su docente vean cómo avanza y puedan acompañarlo.</li>
          <li>Para preparar los informes de lectura y el resumen semanal por correo.</li>
        </ul>
        <p>
          <b>Nunca</b> mostramos publicidad, nunca vendemos ni regalamos datos y nunca los usamos para otra cosa que no sea aprender a
          leer.
        </p>
      </Seccion>

      <Seccion emoji="👀" titulo="¿Quién puede verlos?">
        <ul>
          <li>
            <b>La familia</b> ve los datos de sus propios hijos.
          </li>
          <li>
            <b>La docente</b> ve el avance de las y los estudiantes de su aula.
          </li>
          <li>
            <b>Los compañeros</b> solo ven, en la Copa Lectora del aula, el alias, el avatar y los puntos de la semana.
          </li>
          <li>
            Los servicios que hacen funcionar la plataforma (el servidor donde está alojada y el servicio que envía los correos)
            guardan los datos solo para prestar ese servicio. Si eliges entrar con Google, Google sabe que usas LectoAventura.
          </li>
          <li>
            <b>Dictado con el micrófono:</b> lo hace el propio navegador. En algunos navegadores (por ejemplo, Chrome) la voz se
            procesa en los servidores de la empresa del navegador. LectoAventura no recibe ni guarda la voz: solo el texto que la
            niña o el niño revisa y confirma.
          </li>
        </ul>
      </Seccion>

      <Seccion emoji="✋" titulo="Tus derechos">
        <p>Según la Ley N.º 29733, puedes ver, corregir, eliminar u oponerte al uso de tus datos y los de tus hijos:</p>
        <ul>
          <li>
            <b>Ver y descargar</b> sus datos: en tu panel, en el perfil de tu hija o hijo, toca «Descargar datos».
          </li>
          <li>
            <b>Corregirlos:</b> toca «Editar» en su perfil.
          </li>
          <li>
            <b>Eliminarlos:</b> toca «Eliminar». Sus datos personales se borran de inmediato; el avance queda solo como números sin
            nombre, que ya no se pueden relacionar con nadie.
          </li>
          <li>
            <b>Dejar de recibir el resumen semanal:</b> usa el enlace para darte de baja que viene en cada correo.
          </li>
          <li>Si el perfil lo creó la docente para su aula, pídeselo a ella o a la institución educativa.</li>
        </ul>
        <p>
          Si sientes que no respetamos tus derechos, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del
          Ministerio de Justicia y Derechos Humanos.
        </p>
      </Seccion>

      <Seccion emoji="🤝" titulo="Tu autorización">
        <p>
          Antes de crear el primer perfil, la persona adulta responsable da su consentimiento. En las aulas, al crearlas, la
          docente declara que la institución educativa cuenta con la autorización de las familias. Si esta política cambia, te avisaremos y, si hace falta,
          te pediremos de nuevo tu autorización.
        </p>
      </Seccion>

      <Seccion emoji="🔒" titulo="¿Cómo los protegemos?">
        <ul>
          <li>La conexión va siempre con candado (https).</li>
          <li>Las contraseñas y los PIN se guardan cifrados.</li>
          <li>Después de 5 PIN equivocados, el perfil se bloquea un rato para que nadie adivine.</li>
          <li>Cada acción importante queda en el registro de seguridad.</li>
        </ul>
      </Seccion>

      <Seccion emoji="🍪" titulo="Cookies y memoria del dispositivo">
        <p>
          Solo usamos las cookies necesarias: una para mantener tu sesión abierta y, si entras con Google, otra que dura unos
          minutos mientras vuelves de Google. En la tablet se recuerda para qué familia o aula está activada (30 días) y algunas
          preferencias, como el sonido. <b>No</b> usamos cookies de publicidad ni de seguimiento.
        </p>
      </Seccion>

      <p className="texto-suave politica__volver">
        <Link href="/">Volver al inicio</Link>
      </p>
    </Tarjeta>
  );
}
