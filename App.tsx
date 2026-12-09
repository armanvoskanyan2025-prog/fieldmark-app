import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView, WebViewNavigation } from 'react-native-webview';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import Constants from 'expo-constants';

/* ---------- Настройки стран ---------- */
type CountryKey = 'am' | 'ge';
type Country = {
  key: CountryKey;
  site: string;
  host: string;
  phone: string; // офис: звонок
  whatsapp: string; // офис: WhatsApp (только цифры)
  flag: string;
  title: { ru: string; en: string };
  city: string;
};
const COUNTRIES: Record<CountryKey, Country> = {
  am: {
    key: 'am',
    site: 'https://fieldmark.am',
    host: 'fieldmark.am',
    phone: '+37477558902',
    whatsapp: '37477558902',
    flag: '🇦🇲',
    title: { ru: 'Армения', en: 'Armenia' },
    city: 'Ереван',
  },
  ge: {
    key: 'ge',
    site: 'https://fieldmark.ge',
    host: 'fieldmark.ge',
    phone: '+995596119135',
    whatsapp: '995596119135',
    flag: '🇬🇪',
    title: { ru: 'Грузия', en: 'Georgia' },
    city: 'Тбилиси',
  },
};

const K_COUNTRY = 'fm.country';
const K_FAVS = 'fm.favs';
const K_PUSH_SENT = 'fm.push.sent';
// типы react-native-webview пока не совпадают с React 19.3 — компонент рабочий
const WV: any = WebView;
const APP_UA = `FieldmarkApp/${Constants.expoConfig?.version ?? '1.0.0'}`;

const C = {
  ink: '#17171A',
  bg: '#F5F5F3',
  card: '#FFFFFF',
  line: '#E6E6EA',
  blue: '#2B5BE8',
  green: '#2F5D45',
  call: '#1E9E5A',
  gold: '#E0B04B',
  mute: '#6B6B73',
};

type Fav = { url: string; title: string; added: number };

/* ---------- Уведомления ---------- */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function registerPush(country: Country) {
  try {
    if (!Device.isDevice) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Fieldmark',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }
    const cur = await Notifications.getPermissionsAsync();
    let status = cur.status;
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    if (!projectId) return; // появится после первой облачной сборки
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const sentKey = `${K_PUSH_SENT}.${country.key}`;
    if ((await AsyncStorage.getItem(sentKey)) === token) return;
    await fetch(`${country.site}/app-push.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, country: country.key, platform: Platform.OS }),
    });
    await AsyncStorage.setItem(sentKey, token);
  } catch {
    /* без сети или без сервера — попробуем при следующем запуске */
  }
}

/* ---------- Вспомогательное ---------- */
const isObjectPage = (url: string) => /\/p\/[a-z]{2}\/[^/?#]+/.test(url);
const sameSite = (url: string, c: Country) => {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    return h === c.host || h.endsWith('.' + c.host);
  } catch {
    return false;
  }
};

/* JS, который выполняется на сайте: сообщает заголовок страницы */
const INJECT = `
(function(){
  function send(){ try{ window.ReactNativeWebView.postMessage(JSON.stringify({t:'page',title:document.title||'',url:location.href})); }catch(e){} }
  send();
  var _p=history.pushState; history.pushState=function(){ _p.apply(this,arguments); setTimeout(send,300); };
  window.addEventListener('popstate',function(){ setTimeout(send,300); });
  document.documentElement.classList.add('fm-app');
})();
true;`;

/* ================================================================== */
export default function App() {
  const [ready, setReady] = useState(false);
  const [country, setCountry] = useState<Country | null>(null);
  const [tab, setTab] = useState<'site' | 'favs' | 'contact'>('site');
  const [favs, setFavs] = useState<Fav[]>([]);
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [canBack, setCanBack] = useState(false);
  const [page, setPage] = useState<{ url: string; title: string }>({ url: '', title: '' });
  const [startUrl, setStartUrl] = useState<string>('');
  const web = useRef<WebView>(null);

  /* загрузка сохранённого */
  useEffect(() => {
    (async () => {
      const k = (await AsyncStorage.getItem(K_COUNTRY)) as CountryKey | null;
      const f = await AsyncStorage.getItem(K_FAVS);
      if (f) setFavs(JSON.parse(f));
      if (k && COUNTRIES[k]) {
        setCountry(COUNTRIES[k]);
        setStartUrl(COUNTRIES[k].site);
      }
      setReady(true);
    })();
    return NetInfo.addEventListener((s) => setOnline(s.isConnected !== false));
  }, []);

  /* пуш-уведомления после выбора страны */
  useEffect(() => {
    if (country) registerPush(country);
  }, [country]);

  /* нажатие на уведомление — открыть ссылку */
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = (r.notification.request.content.data as any)?.url;
      if (typeof url === 'string' && url.startsWith('https://')) {
        setTab('site');
        setStartUrl(url + (url.includes('#') ? '' : `#t${Date.now()}`));
      }
    });
    return () => sub.remove();
  }, []);

  /* кнопка «Назад» на Android */
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'site') {
        setTab('site');
        return true;
      }
      if (canBack) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => h.remove();
  }, [canBack, tab]);

  const chooseCountry = async (k: CountryKey) => {
    await AsyncStorage.setItem(K_COUNTRY, k);
    setCountry(COUNTRIES[k]);
    setStartUrl(COUNTRIES[k].site);
    setTab('site');
  };

  const saveFavs = async (list: Fav[]) => {
    setFavs(list);
    await AsyncStorage.setItem(K_FAVS, JSON.stringify(list));
  };
  const isFav = favs.some((f) => f.url === page.url);
  const toggleFav = async () => {
    Haptics.selectionAsync().catch(() => {});
    if (isFav) await saveFavs(favs.filter((f) => f.url !== page.url));
    else
      await saveFavs([
        { url: page.url, title: (page.title || 'Объект').replace(/\s*[|–—-]\s*Fieldmark.*$/i, ''), added: Date.now() },
        ...favs,
      ]);
  };

  /* куда можно уходить внутри приложения, что открывать снаружи */
  const onShouldStart = useCallback(
    (req: { url: string }) => {
      const u = req.url;
      if (!country) return false;
      if (u.startsWith('about:') || u.startsWith('data:') || u.startsWith('blob:')) return true;
      if (/^(tel|mailto|sms|whatsapp|viber|tg|geo|intent|maps|comgooglemaps):/i.test(u)) {
        Linking.openURL(u).catch(() => {});
        return false;
      }
      if (sameSite(u, country)) return true;
      // карты и мессенджеры — в их приложения; всё остальное — в браузер
      Linking.openURL(u).catch(() => {});
      return false;
    },
    [country]
  );

  const onNav = (n: WebViewNavigation) => {
    setCanBack(n.canGoBack);
    setPage({ url: n.url, title: n.title || '' });
  };

  /* ---------- Экраны ---------- */
  if (!ready) {
    return (
      <View style={[s.fill, s.center, { backgroundColor: '#000' }]}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  }

  if (!country) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[s.fill, { backgroundColor: '#000' }]}>
          <StatusBar style="light" />
          <View style={s.pickWrap}>
            <Image source={require('./assets/logo-white.png')} style={s.pickLogo} resizeMode="contain" />
            <Text style={s.pickHint}>Выберите страну · Choose country</Text>
            {(['am', 'ge'] as CountryKey[]).map((k) => (
              <Pressable key={k} onPress={() => chooseCountry(k)} style={({ pressed }) => [s.pickBtn, pressed && { opacity: 0.8 }]}>
                <Text style={s.pickFlag}>{COUNTRIES[k].flag}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.pickTitle}>{COUNTRIES[k].title.ru}</Text>
                  <Text style={s.pickSub}>
                    {COUNTRIES[k].title.en} · {COUNTRIES[k].host}
                  </Text>
                </View>
                <Text style={s.pickArrow}>›</Text>
              </Pressable>
            ))}
            <Text style={s.pickFoot}>Страну можно сменить в любой момент</Text>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const call = () => Linking.openURL(`tel:${country.phone}`).catch(() => {});
  const wa = () =>
    Linking.openURL(`https://wa.me/${country.whatsapp}?text=${encodeURIComponent('Здравствуйте! Пишу из приложения Fieldmark.')}`).catch(() => {});

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.card }]} edges={['top']}>
        <StatusBar style="dark" />

        {/* Сайт — всегда в памяти, чтобы не перезагружать при смене вкладок */}
        <View style={[s.fill, tab !== 'site' && s.hidden]}>
          {online ? (
            <WV
              ref={web}
              source={{ uri: startUrl }}
              style={s.fill}
              applicationNameForUserAgent={APP_UA}
              injectedJavaScript={INJECT}
              onMessage={(e: any) => {
                try {
                  const m = JSON.parse(e.nativeEvent.data);
                  if (m.t === 'page') setPage({ url: m.url, title: m.title });
                } catch {}
              }}
              onShouldStartLoadWithRequest={onShouldStart}
              onNavigationStateChange={onNav}
              onLoadStart={() => setLoading(true)}
              onLoadEnd={() => setLoading(false)}
              geolocationEnabled
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              allowsBackForwardNavigationGestures
              pullToRefreshEnabled
              setSupportMultipleWindows={false}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction
              allowFileAccess
              originWhitelist={['https://*', 'http://*', 'tel:*', 'mailto:*', 'whatsapp:*']}
              onFileDownload={({ nativeEvent }: any) => Linking.openURL(nativeEvent.downloadUrl).catch(() => {})}
              renderError={() => <Offline onRetry={() => web.current?.reload()} />}
            />
          ) : (
            <Offline onRetry={() => NetInfo.refresh()} />
          )}
          {loading && online && (
            <View style={s.loader} pointerEvents="none">
              <ActivityIndicator color={C.ink} />
            </View>
          )}
          {isObjectPage(page.url) && (
            <Pressable onPress={toggleFav} style={[s.favFab, isFav && { backgroundColor: C.gold }]}>
              <Text style={[s.favFabTxt, isFav && { color: C.ink }]}>{isFav ? '★ В избранном' : '☆ В избранное'}</Text>
            </Pressable>
          )}
        </View>

        {tab === 'favs' && (
          <View style={[s.fill, { backgroundColor: C.bg }]}>
            <Text style={s.h1}>Избранное</Text>
            {favs.length === 0 ? (
              <Text style={s.empty}>
                Откройте объект и нажмите «☆ В избранное» — он появится здесь.
              </Text>
            ) : (
              <FlatList
                data={favs}
                keyExtractor={(f) => f.url}
                contentContainerStyle={{ padding: 16, gap: 10 }}
                renderItem={({ item }) => (
                  <Pressable
                    style={s.favRow}
                    onPress={() => {
                      setStartUrl(item.url + `#f${Date.now()}`);
                      setTab('site');
                    }}
                    onLongPress={() =>
                      Alert.alert('Убрать из избранного?', item.title, [
                        { text: 'Отмена', style: 'cancel' },
                        { text: 'Убрать', style: 'destructive', onPress: () => saveFavs(favs.filter((f) => f.url !== item.url)) },
                      ])
                    }
                  >
                    <Text style={s.favTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={s.favSub} numberOfLines={1}>
                      {item.url.replace(/^https:\/\//, '').replace(/#.*$/, '')}
                    </Text>
                  </Pressable>
                )}
              />
            )}
          </View>
        )}

        {tab === 'contact' && (
          <View style={[s.fill, { backgroundColor: C.bg, padding: 20 }]}>
            <Text style={[s.h1, { paddingHorizontal: 0 }]}>
              Связаться · {country.flag} {country.city}
            </Text>
            <Pressable style={[s.bigBtn, { backgroundColor: C.call }]} onPress={call}>
              <Text style={s.bigBtnTxt}>📞 Позвонить в офис</Text>
            </Pressable>
            <Pressable style={[s.bigBtn, { backgroundColor: C.green }]} onPress={wa}>
              <Text style={s.bigBtnTxt}>💬 Написать в WhatsApp</Text>
            </Pressable>
            <Pressable
              style={[s.bigBtn, { backgroundColor: C.blue }]}
              onPress={() => {
                setStartUrl(country.site + '/owner/');
                setTab('site');
              }}
            >
              <Text style={s.bigBtnTxt}>＋ Разместить свой объект</Text>
            </Pressable>

            <View style={s.sep} />
            <Text style={s.small}>Страна</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {(['am', 'ge'] as CountryKey[]).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => chooseCountry(k)}
                  style={[s.chip, country.key === k && { backgroundColor: C.ink, borderColor: C.ink }]}
                >
                  <Text style={[s.chipTxt, country.key === k && { color: '#fff' }]}>
                    {COUNTRIES[k].flag} {COUNTRIES[k].title.ru}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => Linking.openURL(`${country.site}/legal.html`)} style={{ marginTop: 24 }}>
              <Text style={s.link}>Правила и конфиденциальность</Text>
            </Pressable>
            <Text style={[s.small, { marginTop: 8 }]}>Fieldmark · версия {Constants.expoConfig?.version}</Text>
          </View>
        )}

        {/* Нижнее меню */}
        <SafeAreaView edges={['bottom']} style={s.tabs}>
          <Tab label="Объекты" icon="⌂" active={tab === 'site'} onPress={() => {
            if (tab === 'site') { setStartUrl(country.site + `#h${Date.now()}`); }
            setTab('site');
          }} />
          <Tab label="Избранное" icon="★" badge={favs.length} active={tab === 'favs'} onPress={() => setTab('favs')} />
          <Tab label="Позвонить" icon="✆" active={false} onPress={call} />
          <Tab label="Ещё" icon="☰" active={tab === 'contact'} onPress={() => setTab('contact')} />
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Tab(p: { label: string; icon: string; active: boolean; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={p.onPress} style={s.tab} hitSlop={6}>
      <Text style={[s.tabIcon, p.active && { color: C.ink }]}>{p.icon}</Text>
      <Text style={[s.tabLbl, p.active && { color: C.ink, fontWeight: '700' }]}>{p.label}</Text>
      {!!p.badge && (
        <View style={s.badge}>
          <Text style={s.badgeTxt}>{p.badge > 99 ? '99+' : p.badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Offline({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={[s.fill, s.center, { backgroundColor: C.bg, padding: 32 }]}>
      <Text style={{ fontSize: 40 }}>📡</Text>
      <Text style={[s.h1, { textAlign: 'center' }]}>Нет соединения</Text>
      <Text style={[s.empty, { textAlign: 'center' }]}>Проверьте интернет. Избранное доступно и без сети.</Text>
      <Pressable style={[s.bigBtn, { backgroundColor: C.ink, alignSelf: 'stretch' }]} onPress={onRetry}>
        <Text style={s.bigBtnTxt}>Повторить</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', width: 0, height: 0, opacity: 0 },
  loader: { position: 'absolute', top: 12, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 20, padding: 8, borderWidth: 1, borderColor: C.line },

  pickWrap: { flex: 1, padding: 24, justifyContent: 'center' },
  pickLogo: { width: '100%', height: 180, marginBottom: 24 },
  pickHint: { color: '#B9B9C0', textAlign: 'center', marginBottom: 20, fontSize: 15 },
  pickBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#232328', borderRadius: 18, padding: 18, marginBottom: 12, borderWidth: 1, borderColor: '#33333A' },
  pickFlag: { fontSize: 34, marginRight: 14 },
  pickTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  pickSub: { color: '#9A9AA3', fontSize: 13, marginTop: 2 },
  pickArrow: { color: '#fff', fontSize: 28, marginLeft: 8 },
  pickFoot: { color: '#77777F', textAlign: 'center', marginTop: 16, fontSize: 12 },

  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  tabIcon: { fontSize: 20, color: '#9A9AA3' },
  tabLbl: { fontSize: 11, color: '#9A9AA3', marginTop: 2 },
  badge: { position: 'absolute', top: 4, right: '28%', backgroundColor: C.gold, borderRadius: 9, minWidth: 18, paddingHorizontal: 4, alignItems: 'center' },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: C.ink },

  favFab: { position: 'absolute', right: 14, bottom: 14, backgroundColor: C.ink, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 11, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5 },
  favFabTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },

  h1: { fontSize: 24, fontWeight: '800', color: C.ink, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  empty: { color: C.mute, fontSize: 15, paddingHorizontal: 16, lineHeight: 21 },
  favRow: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.line },
  favTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  favSub: { fontSize: 12, color: C.mute, marginTop: 4 },

  bigBtn: { borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 12 },
  bigBtnTxt: { color: '#fff', fontSize: 17, fontWeight: '700' },
  sep: { height: 1, backgroundColor: C.line, marginVertical: 24 },
  small: { color: C.mute, fontSize: 13, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#fff' },
  chipTxt: { fontSize: 15, color: C.ink, fontWeight: '600' },
  link: { color: C.blue, fontSize: 15 },
});
