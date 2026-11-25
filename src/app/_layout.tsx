import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SessionProvider, useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

/**
 * Al tocar un aviso se abre aquello de lo que habla.
 *
 * Un aviso que te deja en la pantalla de inicio te obliga a buscar tú lo que
 * acababa de contarte, que es justo lo que venía a ahorrarte.
 */
function AvisosTocados() {
  const { token } = useSession();
  const respuesta = Notifications.useLastNotificationResponse();

  useEffect(() => {
    if (!token || !respuesta) return;
    if (respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const datos = respuesta.notification.request.content.data as { conversacion?: string };
    if (datos?.conversacion) {
      router.push(`/chat/${datos.conversacion}`);
    } else {
      // Una cita por confirmar se resuelve desde «Pendiente», con su botón.
      router.push('/');
    }
    Notifications.clearLastNotificationResponseAsync();
  }, [respuesta, token]);

  return null;
}

function RootNavigator() {
  const { token, cargando } = useSession();

  if (cargando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <>
    <AvisosTocados />
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.brand,
        headerTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}>
      {/* Sin sesión solo existe la pantalla de entrar. Así no hay forma de llegar
          por accidente a una pantalla que pediría datos del centro sin tenerlos. */}
      <Stack.Protected guard={!token}>
        <Stack.Screen name="entrar" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!token}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="cita/[id]" options={{ title: 'Cita' }} />
        {/* Las dos de clases van declaradas aquí dentro por lo mismo que las
            demás: una ruta que no está en el grupo protegido sigue existiendo,
            y con un enlace directo se abría sin sesión y se quedaba girando. */}
        <Stack.Screen name="clase/[id]" options={{ title: 'Clase' }} />
        <Stack.Screen name="alumno/[id]" options={{ title: 'Alumno' }} />
        <Stack.Screen name="instructor/[id]" options={{ title: 'Instructor' }} />
        <Stack.Screen
          name="chat/[id]"
          options={{
            title: '',
            // Se entra aquí desde «Pendiente» y desde «Chats», así que poner el
            // nombre de la pantalla anterior mentiría la mitad de las veces.
            headerBackButtonDisplayMode: 'minimal',
          }}
        />
      </Stack.Protected>
    </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    /**
     * `KeyboardProvider` es quien mide el teclado.
     *
     * Hasta ahora nadie lo medía: en Android la ventana se encogía sola al
     * salir el teclado y bastaba con no hacer nada. Desde que la app se pinta
     * de borde a borde —obligatorio a partir del SDK 54— la ventana ya no se
     * encoge, así que lo que antes se arreglaba solo ahora hay que calcularlo,
     * y el campo de escribir se quedaba **detrás** del teclado.
     *
     * Esto va arriba del todo porque lo que mide lo consultan pantallas
     * sueltas: el chat, la de entrar y las hojas que suben desde abajo.
     *
     * Las dos barras van translúcidas porque es lo que ya hace el borde a
     * borde: declararlo aquí evita que el módulo intente reservar su hueco
     * otra vez y meta la cabecera un dedo más abajo.
     */
    <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SessionProvider>
          <RootNavigator />
        </SessionProvider>
      </SafeAreaProvider>
    </KeyboardProvider>
  );
}
