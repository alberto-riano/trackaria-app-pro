import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card, Encabezado } from '@/components/ui';
import { endpoints, type Centro, type HorarioDia } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { useSession } from '@/lib/session';
import { cambiarFondo, colors, type Fondo, fondo, radius, space } from '@/lib/theme';
import { laVersion } from '@/lib/version';

/**
 * El centro y tu cuenta.
 *
 * Todo esto es **de lectura**, y es a propósito: cambiar el horario de alguien
 * mueve la disponibilidad que el bot ofrece por WhatsApp, y eso se decide en el
 * panel viendo las consecuencias, no de pie entre dos pacientes. Aquí se viene a
 * mirar «¿quién trabaja el jueves por la tarde?», que es la pregunta que te hace
 * un paciente delante.
 *
 * Por eso la gente va primero y el centro al final. La dirección y el horario
 * del propio centro son lo único de esta pantalla que ya te sabes: nadie abre
 * su app para enterarse de dónde trabaja. Estaban arriba del todo porque es lo
 * primero que manda el servidor, que no es una razón.
 */
export default function CuentaScreen() {
  const insets = useSafeAreaInsets();
  const { usuario, salir } = useSession();
  const [verHorario, setVerHorario] = useState(false);
  const { datos, error, refrescando, refrescar } = useDatos(
    useCallback((token: string) => endpoints.centro(token), []),
  );

  const centro = datos?.centro ?? null;
  // Esta pantalla la miran dos negocios distintos. Un estudio de clases no
  // tiene profesionales ni consulta, y enseñarle los huecos de eso —«todavía no
  // hay profesionales dados de alta», «ningún número conectado»— es acusarle de
  // tener a medias algo que no va a tener nunca.
  const hayCitas = usuario?.centro.citas !== false;
  const hayClases = usuario?.centro.clases === true;
  // Sin el campo es que el servidor todavía no lo manda: no es lo mismo que
  // mandarlo vacío. Decirle «todavía no hay instructores dados de alta» a un
  // estudio que tiene tres sería el mismo error que se viene a arreglar.
  const instructores = centro?.instructores;
  // Las conexiones se enseñan si el centro las usa o si ya las tiene puestas:
  // una clínica que todavía no conectó WhatsApp sí quiere verlo ahí.
  const verWhatsapp = hayCitas || Boolean(centro?.whatsapp.conectado);
  const verCalendario = hayCitas || Boolean(centro?.calendario.conectado);

  return (
    <ScrollView
      contentContainerStyle={[styles.contenido, { paddingTop: insets.top + space.lg }]}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={colors.brand} />}>
      <Encabezado titulo={usuario?.centro.nombre ?? 'Tu centro'} coletilla="Trackaria Pro" />

      {error ? (
        <View style={styles.error} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={styles.errorTexto}>{error}</Text>
        </View>
      ) : null}

      {centro === null ? (
        <ActivityIndicator color={colors.brand} style={styles.cargando} />
      ) : (
        <>
          {hayClases && instructores ? (
            <Bloque titulo={instructores.length === 1 ? 'Instructor' : 'Instructores'}>
              {instructores.length === 0 ? (
                <Text style={styles.vacio}>Todavía no hay instructores dados de alta.</Text>
              ) : (
                instructores.map((instructor) => (
                  <Pressable
                    key={instructor.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Ver la ficha de ${instructor.nombre}`}
                    onPress={() => router.push(`/instructor/${instructor.id}`)}
                    style={({ pressed }) => [styles.profesional, pressed && { opacity: 0.7 }]}>
                    <View style={[styles.punto, { backgroundColor: instructor.color || colors.brand }]} />
                    <View style={styles.profesionalTexto}>
                      <Text style={styles.profesionalNombre}>{instructor.nombre}</Text>
                      {/* Qué da, no su semana: la semana entera está dentro, y
                          aquí lo que se busca es a quién tocar. */}
                      <Text style={styles.imparte}>
                        {instructor.clases.length > 0
                          ? instructor.clases.join('  ·  ')
                          : 'Sin clases asignadas.'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                  </Pressable>
                ))
              )}
            </Bloque>
          ) : null}

          {hayCitas ? (
            <Bloque titulo={centro.profesionales.length === 1 ? 'Profesional' : 'Profesionales'}>
              {centro.profesionales.length === 0 ? (
                <Text style={styles.vacio}>Todavía no hay profesionales dados de alta.</Text>
              ) : (
                centro.profesionales.map((profesional) => (
                  <View key={profesional.id} style={styles.profesional}>
                    <View style={[styles.punto, { backgroundColor: profesional.color || colors.brand }]} />
                    <View style={styles.profesionalTexto}>
                      <Text style={styles.profesionalNombre}>{profesional.nombre}</Text>
                      <Horario dias={profesional.horario} vacio="Sigue el horario del centro." />
                    </View>
                  </View>
                ))
              )}
            </Bloque>
          ) : null}

          {/* Lo que trabaja solo por detrás. Es lo que explica por qué pasan
              cosas sin que nadie las haga, y lo que nadie recuerda si dejó
              conectado. */}
          {verWhatsapp || verCalendario ? (
            <Bloque titulo="Conexiones">
              {verWhatsapp ? (
                <Conexion
                  icono="logo-whatsapp"
                  color="#25D366"
                  titulo="WhatsApp Business"
                  activo={centro.whatsapp.conectado}
                  detalle={
                    centro.whatsapp.conectado
                      ? centro.whatsapp.numero
                      : 'Ningún número conectado.'
                  }
                  nota={
                    centro.whatsapp.conectado
                      ? centro.whatsapp.bot_activo
                        ? centro.whatsapp.confirma_solo
                          ? 'El bot contesta y las citas que reserva quedan confirmadas.'
                          : 'El bot contesta y sus citas te esperan en «Pendiente».'
                        : 'El bot está apagado: contestáis vosotros.'
                      : ''
                  }
                />
              ) : null}
              {verWhatsapp && verCalendario ? <View style={styles.separador} /> : null}
              {verCalendario ? (
                <Conexion
                  icono="logo-google"
                  color="#4285F4"
                  titulo="Google Calendar"
                  activo={centro.calendario.conectado}
                  detalle={
                    centro.calendario.conectado
                      ? centro.calendario.nombre || centro.calendario.cuenta || 'Agenda sincronizada'
                      : 'Sin conectar.'
                  }
                  nota={
                    centro.calendario.conectado && !centro.calendario.sincroniza
                      ? 'La sincronización está pausada.'
                      : ''
                  }
                />
              ) : null}
            </Bloque>
          ) : null}

          {centro.bot.configurado && centro.bot.reglas?.length ? (
            <Bloque titulo="Cómo atiende el bot">
              {centro.bot.saludo ? (
                <View style={styles.saludo}>
                  <Text style={styles.saludoEtiqueta}>SALUDA ASÍ</Text>
                  <Text style={styles.saludoTexto}>«{centro.bot.saludo}»</Text>
                </View>
              ) : null}
              {centro.bot.reglas.map((regla) => (
                <View key={regla} style={styles.regla}>
                  <Ionicons name="ellipse" size={5} color={colors.bot} />
                  <Text style={styles.reglaTexto}>{regla}</Text>
                </View>
              ))}
            </Bloque>
          ) : null}

          {/* Lo único de esta pantalla que se puede cambiar, y es porque no
              sale de este móvil: no toca los datos del centro ni lo que el bot
              ofrece, que es la razón por la que todo lo demás es de lectura. */}
          <Bloque titulo="Fondo">
            <ElFondo />
          </Bloque>

          <Bloque titulo="El centro">
            {centro.direccion ? (
              <Dato icono="location-outline" texto={centro.direccion} />
            ) : null}
            {centro.telefono ? <Dato icono="call-outline" texto={centro.telefono} /> : null}
            {centro.maps_url ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openURL(centro.maps_url)}
                style={({ pressed }) => [styles.enlace, pressed && { opacity: 0.7 }]}>
                <Ionicons name="navigate-outline" size={16} color={colors.brandDark} />
                <Text style={styles.enlaceTexto}>Cómo llegar</Text>
              </Pressable>
            ) : null}
            {/* El horario del centro son siete renglones que casi nunca se
                miran: lo que se consulta es el de una persona, y ese está en
                su ficha. Detrás de un toque para quien lo busque. */}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: verHorario }}
              onPress={() => setVerHorario(!verHorario)}
              style={({ pressed }) => [styles.enlace, pressed && { opacity: 0.7 }]}>
              <Ionicons
                name={verHorario ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={colors.brandDark}
              />
              <Text style={styles.enlaceTexto}>
                {verHorario ? 'Ocultar el horario' : 'Ver el horario del centro'}
              </Text>
            </Pressable>
            {verHorario ? <Horario dias={centro.horario} vacio="Sin horario guardado." /> : null}
          </Bloque>
        </>
      )}

      <View style={styles.panel}>
        <Ionicons name="desktop-outline" size={18} color={colors.muted} />
        <Text style={styles.panelTexto}>
          {hayCitas
            ? 'Los horarios, el bot y las conexiones se cambian desde el panel de Trackaria, en la versión web. Aquí solo se consulta.'
            : 'Los horarios, las clases y los instructores se cambian desde el panel de Trackaria, en la versión web. Aquí solo se consulta.'}
        </Text>
      </View>

      <View style={styles.pie}>
        <Text style={styles.quien}>{usuario?.nombre}</Text>
        {usuario && usuario.nombre !== usuario.email ? (
          <Text style={styles.correo}>{usuario.email}</Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={salir}
          style={({ pressed }) => [styles.salir, pressed && { opacity: 0.7 }]}>
          <Text style={styles.salirTexto}>Cerrar sesión</Text>
        </Pressable>
        <LaVersion />
      </View>
    </ScrollView>
  );
}

/**
 * Qué versión se está probando.
 *
 * Un renglón pequeño y el último de la pantalla: no es algo que nadie venga a
 * mirar, pero es lo primero que hay que preguntar cuando alguien dice que algo
 * no le va. Al tocarlo cuenta si lo que corre es lo que se instaló o una
 * corrección que llegó después.
 */
function LaVersion() {
  const [verDetalle, setVerDetalle] = useState(false);
  const { linea, detalle } = laVersion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${linea}. Toca para ver el detalle.`}
      accessibilityState={{ expanded: verDetalle }}
      onPress={() => setVerDetalle((puesto) => !puesto)}
      style={styles.version}>
      <Text style={styles.versionTexto}>{linea}</Text>
      {verDetalle ? <Text style={styles.versionDetalle}>{detalle}</Text> : null}
    </Pressable>
  );
}

/** Las dos pieles, para ir viendo cuál convence. */
function ElFondo() {
  const [cambiando, setCambiando] = useState(false);
  const opciones: { valor: Fondo; nombre: string; muestra: string }[] = [
    { valor: 'crema', nombre: 'Crema', muestra: '#f4efe3' },
    { valor: 'gris', nombre: 'Gris', muestra: '#f6f8f7' },
  ];
  return (
    <>
      <View style={styles.fondos}>
        {opciones.map((opcion) => (
          <Pressable
            key={opcion.valor}
            accessibilityRole="radio"
            accessibilityState={{ selected: fondo === opcion.valor, disabled: cambiando }}
            disabled={cambiando || fondo === opcion.valor}
            onPress={() => { setCambiando(true); cambiarFondo(opcion.valor); }}
            style={({ pressed }) => [
              styles.fondo,
              fondo === opcion.valor && styles.fondoElegido,
              pressed && { opacity: 0.7 },
            ]}>
            <View style={[styles.muestra, { backgroundColor: opcion.muestra }]} />
            <Text style={[styles.fondoNombre, fondo === opcion.valor && styles.fondoNombreElegido]}>
              {opcion.nombre}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.fondoNota}>
        {cambiando ? 'Reiniciando…' : 'Al cambiarlo la app se reinicia sola.'}
      </Text>
    </>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={styles.bloque}>
      <Text style={styles.bloqueTitulo}>{titulo.toUpperCase()}</Text>
      <Card style={styles.bloqueCaja}>{children}</Card>
    </View>
  );
}

function Dato({ icono, texto }: { icono: 'location-outline' | 'call-outline'; texto: string }) {
  return (
    <View style={styles.dato}>
      <Ionicons name={icono} size={16} color={colors.faint} />
      <Text style={styles.datoTexto}>{texto}</Text>
    </View>
  );
}

function Conexion({
  icono, color, titulo, activo, detalle, nota,
}: {
  icono: 'logo-whatsapp' | 'logo-google';
  color: string;
  titulo: string;
  activo: boolean;
  detalle: string;
  nota: string;
}) {
  return (
    <View style={styles.conexion}>
      <View style={[styles.conexionIcono, !activo && styles.conexionApagada]}>
        <Ionicons name={icono} size={20} color={activo ? color : colors.faint} />
      </View>
      <View style={styles.conexionTexto}>
        <View style={styles.conexionLinea}>
          <Text style={styles.conexionTitulo}>{titulo}</Text>
          <View style={[styles.estado, { backgroundColor: activo ? colors.successSoft : '#f3f4f6' }]}>
            <Text style={[styles.estadoTexto, { color: activo ? colors.success : colors.muted }]}>
              {activo ? 'Conectado' : 'Sin conectar'}
            </Text>
          </View>
        </View>
        <Text style={styles.conexionDetalle}>{detalle}</Text>
        {nota ? <Text style={styles.conexionNota}>{nota}</Text> : null}
      </View>
    </View>
  );
}

/** La semana de alguien. Solo los días que trabaja: los cerrados no se mandan. */
function Horario({ dias, vacio }: { dias: HorarioDia[]; vacio: string }) {
  if (dias.length === 0) return <Text style={styles.vacio}>{vacio}</Text>;
  return (
    <View style={styles.horario}>
      {dias.map((dia) => (
        <View key={dia.dia} style={styles.horarioFila}>
          <Text style={styles.horarioDia}>{dia.dia}</Text>
          <Text style={styles.horarioTramos}>{dia.tramos.join(' · ')}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: space.lg, paddingBottom: space.xxl, gap: space.lg },
  cargando: { marginVertical: space.xl },
  bloque: { gap: space.sm },
  bloqueTitulo: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: colors.faint, paddingHorizontal: space.xs },
  bloqueCaja: { gap: space.sm },
  fondos: { flexDirection: 'row', gap: space.sm },
  fondo: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
    minHeight: 44, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border,
  },
  fondoElegido: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  muestra: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.border },
  fondoNombre: { fontSize: 14, fontWeight: '700', color: colors.muted },
  fondoNombreElegido: { color: colors.brandDark },
  fondoNota: { fontSize: 12, color: colors.faint },
  dato: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  datoTexto: { flex: 1, fontSize: 15, color: colors.muted },
  vacio: { fontSize: 14, color: colors.faint, fontStyle: 'italic' },
  horario: { gap: 3, marginTop: space.xs },
  horarioFila: { flexDirection: 'row', gap: space.sm },
  horarioDia: { width: 82, fontSize: 14, fontWeight: '700', color: colors.text },
  horarioTramos: { flex: 1, fontSize: 14, color: colors.muted },
  profesional: { flexDirection: 'row', gap: space.md, paddingVertical: space.xs },
  punto: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  profesionalTexto: { flex: 1, gap: 2 },
  profesionalNombre: { fontSize: 16, fontWeight: '700', color: colors.text },
  imparte: { fontSize: 14, color: colors.muted },
  conexion: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  conexionIcono: {
    width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.background,
    alignItems: 'center', justifyContent: 'center',
  },
  conexionApagada: { opacity: 0.6 },
  conexionTexto: { flex: 1, gap: 2 },
  conexionLinea: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  conexionTitulo: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  estado: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  estadoTexto: { fontSize: 11, fontWeight: '800' },
  conexionDetalle: { fontSize: 14, color: colors.muted },
  conexionNota: { fontSize: 13, color: colors.faint, lineHeight: 18, marginTop: 1 },
  separador: { height: 1, backgroundColor: colors.border, marginVertical: space.xs },
  saludo: { gap: 3, marginBottom: space.xs },
  saludoEtiqueta: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5, color: colors.faint },
  saludoTexto: { fontSize: 14, color: colors.text, lineHeight: 20, fontStyle: 'italic' },
  regla: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  reglaTexto: { flex: 1, fontSize: 14, color: colors.muted, lineHeight: 20 },
  enlace: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 40, borderRadius: radius.md, backgroundColor: colors.brandSoft, marginTop: space.xs,
  },
  enlaceTexto: { fontSize: 14, fontWeight: '700', color: colors.brandDark },
  panel: {
    flexDirection: 'row', gap: space.md, alignItems: 'flex-start',
    backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: space.lg,
  },
  panelTexto: { flex: 1, fontSize: 14, color: colors.muted, lineHeight: 20 },
  pie: { alignItems: 'center', gap: space.xs },
  quien: { fontSize: 14, fontWeight: '700', color: colors.muted },
  correo: { fontSize: 12, color: colors.faint },
  salir: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.lg, marginTop: space.xs },
  salirTexto: { fontSize: 15, fontWeight: '700', color: colors.danger },
  version: { alignItems: 'center', gap: space.xs, marginTop: space.md, paddingVertical: space.sm, paddingHorizontal: space.lg },
  versionTexto: { fontSize: 11, color: colors.faint },
  versionDetalle: { maxWidth: 280, fontSize: 11, lineHeight: 16, color: colors.faint, textAlign: 'center' },
  error: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: space.md,
  },
  errorTexto: { flex: 1, fontSize: 14, color: colors.danger, fontWeight: '600' },
});
