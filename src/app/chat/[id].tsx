import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { KeyboardChatScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, endpoints, type Chat, type Mensaje } from '@/lib/api';
import { useDatos } from '@/lib/datos';
import { hora } from '@/lib/format';
import { conMarcas } from '@/lib/marcas';
import { useSession } from '@/lib/session';
import { colors, radius, space } from '@/lib/theme';

/**
 * Una conversación, con el mando del bot arriba.
 *
 * El control de «Bot / Contesto yo» es el motivo de que esta pantalla exista.
 * Mientras lo lleva el bot **no se puede escribir**: si pudieras, acabaríais
 * contestando los dos a la vez a la misma persona. Para escribir hay que
 * quitárselo, y eso es un gesto explícito y reversible.
 */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useSession();
  const { datos, error, recargar } = useDatos(
    useCallback((clave: string) => endpoints.chat(clave, id), [id]),
    // Una conversación abierta es lo más parecido a WhatsApp que hay aquí:
    // mientras la miras, los mensajes que entran tienen que aparecer solos.
    { cada: 8_000 },
  );

  const [borrador, setBorrador] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [fallo, setFallo] = useState('');
  const scroll = useRef<React.ComponentRef<typeof KeyboardChatScrollView>>(null);
  const insets = useSafeAreaInsets();

  /**
   * El hueco de abajo: el del indicador de inicio o el de la barra de botones.
   *
   * Lo dice el móvil —`insets.bottom`—, con un mínimo para los que no reservan
   * nada. Sale tres veces y tienen que ser el mismo número: es el alto de la
   * franja que hay debajo de la barra de escribir, y de él dependen cuánto sube
   * la barra con el teclado y cuánto tiene que apartarse el hilo.
   */
  const hueco = Math.max(insets.bottom, space.xs);

  /**
   * Si el último mensaje está a la vista.
   *
   * Decide una sola cosa: si un mensaje que entra te lleva al final. Estando
   * abajo, sí —es lo que esperas de un chat—. Leyendo lo de hace un mes, no:
   * antes te arrancaba de donde estabas cada vez que alguien escribía.
   *
   * Lo dice el propio hilo, que es quien sabe dónde está.
   */
  const [alFinal, setAlFinal] = useState(true);

  /**
   * Lo alto que es el hilo ahora mismo.
   *
   * Hace falta porque la barra de escribir crece con lo que escribes: un
   * mensaje de cuatro líneas le quita cuatro líneas al hilo, y el último
   * mensaje se quedaba detrás de lo que estabas tecleando. Cuando el hilo
   * encoge y estabas al final, se vuelve a bajar.
   */
  const altoDelHilo = useRef(0);

  const chat = datos?.chat ?? null;
  const mensajes = datos?.mensajes ?? [];
  // Se mira si ya ha escrito alguien del centro: el aviso al paciente se manda
  // con el primer mensaje real, así que solo hay que anunciarlo una vez.
  const yaIntervenido = mensajes.some((mensaje) => mensaje.de === 'centro');

  async function enviar() {
    const texto = borrador.trim();
    if (!texto || !token || enviando) return;
    setEnviando(true);
    setFallo('');
    try {
      await endpoints.enviar(token, id, texto);
      setBorrador('');
      // Lo acabas de escribir tú, así que al final aunque estuvieras leyendo
      // hacia arriba: tu propio mensaje nunca se manda a un sitio que no ves.
      setAlFinal(true);
      await recargar();
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    } catch (problema) {
      setFallo(problema instanceof ApiError ? problema.message : 'No se ha podido enviar.');
    } finally {
      setEnviando(false);
    }
  }

  async function cambiarMando(activo: boolean) {
    if (!token || cambiando || chat?.bot === activo) return;
    setCambiando(true);
    setFallo('');
    try {
      await endpoints.bot(token, id, activo);
      await recargar();
    } catch (problema) {
      setFallo(problema instanceof ApiError ? problema.message : 'No se ha podido cambiar.');
    } finally {
      setCambiando(false);
    }
  }

  return (
    <View style={styles.pantalla}>
      <Stack.Screen options={{ headerTitle: () => (chat ? <Titulo chat={chat} /> : null) }} />

      {chat ? <Mando bot={chat.bot} ocupado={cambiando} onCambiar={cambiarMando} /> : null}

      {error || fallo ? (
        <View style={styles.error} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={styles.errorTexto}>{error || fallo}</Text>
        </View>
      ) : null}

      {chat === null ? (
        <ActivityIndicator color={colors.brand} style={styles.cargando} />
      ) : (
        /**
         * El hilo. No es un `ScrollView` normal: es el del módulo del teclado.
         *
         * Un `ScrollView` corriente no sabe que ha salido un teclado, así que
         * al abrirlo el último mensaje se quedaba detrás. Este aparta el
         * contenido y mueve la posición **en el mismo fotograma** en el que el
         * teclado sube, que es lo que hace que no se vea un salto.
         *
         * `offset` es lo que ya hay entre el hilo y el borde de abajo: el
         * hueco del indicador. Sin decírselo, apartaría de más y dejaría una
         * franja en blanco justo encima de las teclas.
         */
        <KeyboardChatScrollView
          ref={scroll}
          style={styles.hiloCaja}
          contentContainerStyle={styles.hilo}
          offset={hueco}
          // Como Telegram: el hilo sube con el teclado estés donde estés. Lo
          // que se escribe se escribe sobre lo último que se dijo.
          keyboardLiftBehavior="always"
          // Y se puede bajar el teclado arrastrándolo sobre el hilo, sin
          // buscar ningún botón.
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          onEndVisible={setAlFinal}
          onContentSizeChange={() => {
            if (alFinal) scroll.current?.scrollToEnd({ animated: false });
          }}
          onLayout={(evento) => {
            const alto = evento.nativeEvent.layout.height;
            const antes = altoDelHilo.current;
            altoDelHilo.current = alto;
            // Sin animar: la barra crece de golpe, y una animación aquí se
            // vería como que el hilo persigue a lo que escribes.
            if (antes > 0 && alto < antes && alFinal) {
              scroll.current?.scrollToEnd({ animated: false });
            }
          }}>
          {mensajes.map((mensaje) => (
            <Burbuja key={mensaje.id} mensaje={mensaje} />
          ))}
        </KeyboardChatScrollView>
      )}

      {/**
        * La barra de escribir, pegada al teclado.
        *
        * Sube con él fotograma a fotograma, y al llegar arriba se vuelve a
        * bajar el `hueco`: ese hueco es el del indicador de inicio, y con el
        * teclado delante ese sitio ya no existe. Sin bajarlo quedaba una
        * franja en blanco entre lo que escribes y las teclas.
        */}
      <KeyboardStickyView offset={{ closed: 0, opened: hueco }}>
        {chat?.bot !== false ? (
          <View style={styles.bloqueado}>
            <Ionicons name="sparkles" size={18} color={colors.bot} />
            <Text style={styles.bloqueadoTexto}>
              Está contestando el bot. Toca <Text style={styles.resalte}>Contesto yo</Text> para escribir tú.
            </Text>
          </View>
        ) : (
          <View style={styles.barra}>
            {!yaIntervenido ? (
              <Text style={styles.aviso}>Al enviar, se le dirá que a partir de ahora le atiende una persona.</Text>
            ) : null}
            <View style={styles.campoFila}>
              <TextInput
                style={styles.campo}
                value={borrador}
                onChangeText={setBorrador}
                placeholder="Escribe un mensaje…"
                placeholderTextColor={colors.faint}
                multiline
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar"
                disabled={!borrador.trim() || enviando}
                onPress={enviar}
                style={({ pressed }) => [
                  styles.enviar,
                  (!borrador.trim() || enviando) && styles.enviarApagado,
                  pressed && { opacity: 0.7 },
                ]}>
                {enviando ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={20} color="#fff" />}
              </Pressable>
            </View>
          </View>
        )}
        {/* El hueco del indicador de inicio. Va dentro de lo que sube con el
            teclado para que suba con él y acabe escondido detrás. */}
        <View style={[styles.huecoFondo, { height: hueco }]} />
      </KeyboardStickyView>
    </View>
  );
}

/**
 * El nombre de quien escribe y, detrás, su ficha.
 *
 * Es leyendo la conversación cuando hace falta lo que la conversación no
 * cuenta —cuántas sesiones le quedan del bono, a qué clases viene—, y hasta
 * ahora eso eran cuatro pasos: atrás, Alumnos, buscar y escribir el nombre.
 *
 * Si el número no está dado de alta no hay ficha a la que ir, y entonces es
 * texto a secas: un nombre con galón que no lleva a ningún sitio se toca una
 * vez, no pasa nada, y ya no se vuelve a tocar el de los que sí llevan.
 */
function Titulo({ chat }: { chat: Chat }) {
  if (!chat.alumno) {
    return <Text style={styles.tituloSolo} numberOfLines={1}>{chat.persona}</Text>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Ver la ficha de ${chat.persona}`}
      onPress={() => router.push(`/alumno/${chat.alumno}`)}
      style={({ pressed }) => [styles.titulo, pressed && { opacity: 0.6 }]}>
      <Text style={styles.tituloTexto} numberOfLines={1}>{chat.persona}</Text>
      <Ionicons name="chevron-forward" size={15} color={colors.brand} />
    </Pressable>
  );
}

/** Quién contesta. Dos opciones y siempre a la vista. */
function Mando({ bot, ocupado, onCambiar }: { bot: boolean; ocupado: boolean; onCambiar: (valor: boolean) => void }) {
  return (
    <View style={styles.mando}>
      {/* Una píldora de dos mitades y no dos botones sueltos: lo que se elige
          es entre dos, y así se ve de un vistazo cuál está puesta sin tener
          que comparar dos bordes. */}
      <View style={styles.pastilla}>
        <Opcion
          activa={bot}
          ocupado={ocupado}
          icono="sparkles"
          texto="Lo lleva el bot"
          color={colors.bot}
          onPress={() => onCambiar(true)}
        />
        <Opcion
          activa={!bot}
          ocupado={ocupado}
          icono="person"
          texto="Contesto yo"
          color={colors.brandDark}
          onPress={() => onCambiar(false)}
        />
      </View>
    </View>
  );
}

function Opcion({
  activa, ocupado, icono, texto, color, onPress,
}: {
  activa: boolean;
  ocupado: boolean;
  icono: 'sparkles' | 'person';
  texto: string;
  /**
   * El de quien contesta: morado el bot, verde tú.
   *
   * Son los mismos de las burbujas, y por eso cada mitad lleva el suyo en vez
   * de uno solo para las dos. Leyendo el hilo, el morado ya quiere decir «esto
   * lo ha escrito el bot»; si el mando fuese verde con el bot puesto, el color
   * dejaría de significar nada. Puesto solo en el texto y el icono, y con la
   * mitad elegida en blanco, el morado ocupa una décima parte de lo que
   * ocupaba y sigue diciendo lo mismo.
   */
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: activa, disabled: ocupado }}
      disabled={ocupado || activa}
      onPress={onPress}
      style={({ pressed }) => [
        styles.opcion,
        activa && styles.opcionActiva,
        (pressed || ocupado) && { opacity: 0.8 },
      ]}>
      <Ionicons name={icono} size={15} color={activa ? color : colors.muted} />
      <Text style={[styles.opcionTexto, { color: activa ? color : colors.muted }]}>{texto}</Text>
    </Pressable>
  );
}

function Burbuja({ mensaje }: { mensaje: Mensaje }) {
  const esBot = mensaje.de === 'bot';
  // El bot contesta **en nombre del centro**, no es el paciente. Ponerlo a la
  // izquierda, del lado de quien escribe desde fuera, hacía leer la conversación
  // al revés. Va a la derecha, con los mensajes del centro, y se distingue por
  // el morado y por su firma.
  const nuestro = mensaje.de === 'centro' || esBot;
  const mio = mensaje.de === 'centro';
  const cuando = hora(new Date(mensaje.cuando));
  return (
    <View style={[styles.burbujaFila, nuestro && styles.burbujaFilaMia]}>
      <View style={[styles.burbuja, mio && styles.burbujaMia, esBot && styles.burbujaBot]}>
        {esBot ? (
          <View style={styles.firma}>
            <Ionicons name="sparkles" size={11} color={colors.bot} />
            <Text style={styles.firmaTexto}>Bot</Text>
          </View>
        ) : null}
        {mio && mensaje.autor ? <Text style={styles.autor}>{mensaje.autor}</Text> : null}
        {/* El texto y la hora, uno al lado del otro y con permiso para pasar
            de línea. Si el mensaje es corto van juntos, y si llena el ancho
            la hora se baja ella sola a la derecha. Nada va suelto encima de
            nada, así que no hay forma de que se monten. */}
        <View style={styles.cuerpo}>
          <Text style={[styles.burbujaTexto, mio && styles.burbujaTextoMio]}>
            {conMarcas(mensaje.texto).map((trozo, orden) => (
              <Text key={orden} style={trozo.estilos.map((estilo) => styles[estilo])}>{trozo.texto}</Text>
            ))}
          </Text>
          <Text style={[styles.burbujaHora, mio && styles.burbujaHoraMia]}>{cuando}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colors.background },
  cargando: { marginTop: space.xxl },
  // El hilo se queda con lo que sobra: así, al crecer la barra de escribir con
  // un mensaje largo, se encoge él y no se sale nada por abajo.
  hiloCaja: { flex: 1 },
  mando: {
    padding: space.md,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pastilla: {
    flexDirection: 'row', padding: 3, gap: 3,
    borderRadius: radius.pill, backgroundColor: colors.border,
  },
  opcion: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    minHeight: 38, borderRadius: radius.pill,
  },
  // La mitad puesta se levanta sobre la otra: en blanco y con una sombra corta,
  // que es lo que la hace parecer una pastilla encima y no un trozo pintado.
  opcionActiva: {
    backgroundColor: colors.surface,
    shadowColor: '#0c1f31', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  opcionTexto: { fontSize: 14, fontWeight: '700' },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: 240 },
  tituloTexto: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: colors.text },
  tituloSolo: { maxWidth: 240, fontSize: 17, fontWeight: '700', color: colors.text },
  hilo: { padding: space.lg, gap: space.sm },
  burbujaFila: { flexDirection: 'row' },
  burbujaFilaMia: { justifyContent: 'flex-end' },
  burbuja: {
    maxWidth: '82%', backgroundColor: colors.surface, borderRadius: radius.lg,
    borderWidth: 1, borderColor: colors.border, padding: space.md, gap: 3,
  },
  burbujaBot: { backgroundColor: colors.botSoft, borderColor: '#ddd6fe' },
  burbujaMia: { backgroundColor: colors.brand, borderColor: colors.brand },
  firma: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  firmaTexto: { fontSize: 11, fontWeight: '800', color: colors.bot, letterSpacing: 0.3 },
  autor: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.3 },
  // El texto manda y la hora le sigue. `flexShrink` es lo que deja que el
  // texto se estreche hasta el ancho de la burbuja y parta él solo: sin eso
  // se mide por su línea más larga y se sale.
  cuerpo: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end',
    justifyContent: 'flex-end', columnGap: space.sm,
  },
  burbujaTexto: { flexShrink: 1, fontSize: 15, color: colors.text, lineHeight: 21 },
  burbujaTextoMio: { color: '#fff' },
  // El formato de WhatsApp dentro de la burbuja. Van sueltos y no mezclados
  // con el estilo del texto porque un trozo puede llevar varios a la vez.
  negrita: { fontWeight: '700' },
  cursiva: { fontStyle: 'italic' },
  tachado: { textDecorationLine: 'line-through' },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
  // Pegada al borde de abajo del texto, como en WhatsApp. Estuvo puesta
  // `position: absolute` con un hueco de texto transparente reservándole el
  // sitio dentro del párrafo; en Android se veía la hora dos veces, porque
  // allí un color sin opacidad ninguna no se distingue de «sin color» y el
  // hueco salía pintado del color del mensaje. Ahora no hay nada invisible.
  // El `marginTop` negativo solo se nota cuando la hora se ha bajado sola:
  // le quita a esa línea el aire de más y la deja pegada al texto, como en
  // WhatsApp. Cuando va al lado no cambia nada, porque se alinean por abajo.
  burbujaHora: { marginTop: -3, fontSize: 11, lineHeight: 15, color: colors.faint },
  burbujaHoraMia: { color: 'rgba(255,255,255,0.75)' },
  bloqueado: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
    padding: space.lg,
  },
  // El fondo de la franja de abajo, que asoma mientras el teclado se mueve.
  huecoFondo: { backgroundColor: colors.surface },
  bloqueadoTexto: { flex: 1, fontSize: 14, color: colors.muted, lineHeight: 20 },
  resalte: { fontWeight: '800', color: colors.brandDark },
  barra: {
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
    padding: space.md, gap: space.sm,
  },
  aviso: { fontSize: 12, color: colors.faint, paddingHorizontal: space.xs },
  campoFila: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  campo: {
    flex: 1, maxHeight: 120, minHeight: 44, borderRadius: radius.lg,
    backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.md,
    fontSize: 15, color: colors.text,
  },
  enviar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  enviarApagado: { backgroundColor: colors.faint },
  error: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm,
    backgroundColor: colors.dangerSoft, padding: space.md,
  },
  errorTexto: { flex: 1, fontSize: 14, color: colors.danger, fontWeight: '600' },
});
