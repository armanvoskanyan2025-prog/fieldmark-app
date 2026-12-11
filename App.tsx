import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  FlatList,
  Image,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  Share,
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
import { Ionicons } from '@expo/vector-icons';

/* ---------- Страны ---------- */
type CountryKey = 'am' | 'ge';
type Lang = 'ru' | 'en' | 'hy' | 'ka';
type Country = {
  key: CountryKey;
  site: string;
  host: string;
  phone: string;
  whatsapp: string;
  flag: string;
  langs: Lang[]; // языки сайта страны
  local: Lang; // местный язык
};
const COUNTRIES: Record<CountryKey, Country> = {
  am: {
    key: 'am',
    site: 'https://fieldmark.am',
    host: 'fieldmark.am',
    phone: '+37477558902',
    whatsapp: '37477558902',
    flag: '🇦🇲',
    langs: ['hy', 'ru', 'en'],
    local: 'hy',
  },
  ge: {
    key: 'ge',
    site: 'https://fieldmark.ge',
    host: 'fieldmark.ge',
    phone: '+995596119135',
    whatsapp: '995596119135',
    flag: '🇬🇪',
    langs: ['ka', 'ru', 'en'],
    local: 'ka',
  },
};
/* на fieldmark.ge грузинский хранится на сайте под кодом 'hy' */
const siteCode = (c: Country, l: Lang) => (c.key === 'ge' && l === 'ka' ? 'hy' : l);
const LANG_NAME: Record<Lang, string> = { hy: 'Հայերեն', ka: 'ქართული', ru: 'Русский', en: 'English' };

/* ---------- Тексты интерфейса ---------- */
const TXT = {
  ru: {
    home: 'Объекты', favs: 'Избранное', add: 'Разместить', more: 'Ещё', back: 'Назад',
    favsEmpty: 'Здесь будут сохранённые объекты. Откройте объект и нажмите «В избранное».',
    remove: 'Убрать', removeQ: 'Убрать из избранного?', cancel: 'Отмена',
    contact: 'Связаться с офисом', call: 'Позвонить', wa: 'Написать в WhatsApp',
    country: 'Страна', language: 'Язык', shareApp: 'Поделиться Филдмарк', rules: 'Правила и конфиденциальность',
    am: 'Армения', ge: 'Грузия', city_am: 'Ереван', city_ge: 'Тбилиси',
    offline: 'Нет соединения', offlineHint: 'Проверьте интернет. Избранное доступно и без сети.', retry: 'Повторить',
    waHello: 'Здравствуйте! Пишу из приложения Филдмарк.', version: 'версия',
    account: 'Личный кабинет', projects: 'Проекты', about: 'О компании', contacts: 'Контакты',
  },
  en: {
    home: 'Properties', favs: 'Favorites', add: 'List', more: 'More', back: 'Back',
    favsEmpty: 'Saved properties will appear here. Open a property and tap “Save”.',
    remove: 'Remove', removeQ: 'Remove from favorites?', cancel: 'Cancel',
    contact: 'Contact the office', call: 'Call', wa: 'Message on WhatsApp',
    country: 'Country', language: 'Language', shareApp: 'Share Fieldmark', rules: 'Rules & privacy',
    am: 'Armenia', ge: 'Georgia', city_am: 'Yerevan', city_ge: 'Tbilisi',
    offline: 'No connection', offlineHint: 'Check your internet. Favorites work offline.', retry: 'Try again',
    waHello: 'Hello! I am writing from the Fieldmark app.', version: 'version',
    account: 'My account', projects: 'Projects', about: 'About us', contacts: 'Contacts',
  },
  hy: {
    home: 'Գույքեր', favs: 'Ընտրյալներ', add: 'Տեղադրել', more: 'Ավելին', back: 'Հետ',
    favsEmpty: 'Այստեղ կլինեն պահված գույքերը։ Բացեք գույքը և սեղմեք «Պահել»։',
    remove: 'Հեռացնել', removeQ: 'Հեռացնե՞լ ընտրյալներից', cancel: 'Չեղարկել',
    contact: 'Կապ գրասենյակի հետ', call: 'Զանգահարել', wa: 'Գրել WhatsApp-ով',
    country: 'Երկիր', language: 'Լեզու', shareApp: 'Կիսվել Ֆիլդմարկով', rules: 'Կանոններ և գաղտնիություն',
    am: 'Հայաստան', ge: 'Վրաստան', city_am: 'Երևան', city_ge: 'Թբիլիսի',
    offline: 'Կապ չկա', offlineHint: 'Ստուգեք ինտերնետը։ Ընտրյալները հասանելի են առանց ցանցի։', retry: 'Կրկնել',
    waHello: 'Բարև Ձեզ։ Գրում եմ Ֆիլդմարկ հավելվածից։', version: 'տարբերակ',
    account: 'Անձնական էջ', projects: 'Նախագծեր', about: 'Մեր մասին', contacts: 'Կոնտակտներ',
  },
  ka: {
    home: 'ობიექტები', favs: 'რჩეულები', add: 'განთავსება', more: 'მეტი', back: 'უკან',
    favsEmpty: 'აქ იქნება შენახული ობიექტები. გახსენით ობიექტი და დააჭირეთ „შენახვა“.',
    remove: 'წაშლა', removeQ: 'წავშალოთ რჩეულებიდან?', cancel: 'გაუქმება',
    contact: 'ოფისთან დაკავშირება', call: 'დარეკვა', wa: 'მიწერა WhatsApp-ში',
    country: 'ქვეყანა', language: 'ენა', shareApp: 'ფილდმარკის გაზიარება', rules: 'წესები და კონფიდენციალურობა',
    am: 'სომხეთი', ge: 'საქართველო', city_am: 'ერევანი', city_ge: 'თბილისი',
    offline: 'კავშირი არ არის', offlineHint: 'შეამოწმეთ ინტერნეტი. რჩეულები ხელმისაწვდომია ქსელის გარეშე.', retry: 'თავიდან',
    waHello: 'გამარჯობა! გწერთ ფილდმარკის აპლიკაციიდან.', version: 'ვერსია',
    account: 'პირადი კაბინეტი', projects: 'პროექტები', about: 'ჩვენ შესახებ', contacts: 'კონტაქტები',
  },
};
type Dict = typeof TXT.ru;

/* ---------- Хранилище ---------- */
const K_COUNTRY = 'fm.country';
const K_LANG = 'fm.lang';
const K_FAVS = 'fm.favs2'; // { [host]: Fav[] }
const K_PENDING = 'fm.favs.pending'; // { [host]: url[] } — удалить на сайте при следующем открытии
const K_PUSH_SENT = 'fm.push.sent';
const WV: any = WebView; // типы react-native-webview пока не совпадают с React 19.3 — компонент рабочий
const APP_UA = `FieldmarkApp/${Constants.expoConfig?.version ?? '1.0.0'}`;

const C = {
  ink: '#17171A', bg: '#F5F5F3', card: '#FFFFFF', line: '#E6E6EA',
  blue: '#2B5BE8', green: '#2F5D45', call: '#1E9E5A', gold: '#E0B04B', mute: '#6B6B73',
};

type Fav = { u: string; t?: string; p?: string; i?: string; a?: string; c?: string; ts?: number };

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
    if (!projectId) return;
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
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const sameSite = (url: string, c: Country) => {
  const h = hostOf(url);
  return h === c.host || h.endsWith('.' + c.host);
};
const pathOf = (url: string) => {
  try {
    return new URL(url).pathname;
  } catch {
    return '/';
  }
};
/* у страниц /p/... на сайте уже есть свои кнопки «Карта» и «Назад» */
const hasOwnBack = (url: string) => /^\/(p\/[a-z]{2}\/|owner|owner-test)/.test(pathOf(url));
const isHome = (url: string) => {
  const p = pathOf(url);
  return p === '/' || p === '' || p === '/index.html';
};
const countryByHost = (h: string): Country | null =>
  (Object.values(COUNTRIES) as Country[]).find((c) => h === c.host || h.endsWith('.' + c.host)) || null;

/* JS на сайте: сообщает заголовок/адрес страницы (fm-app-ui.js на сайте шлёт избранное, язык и «поделиться») */
const INJECT = `
(function(){
  /* есть ли на странице своя кнопка «назад / на главную» вверху */
  function ownBack(){
    try{
      var els=document.querySelectorAll('a,button');
      for(var i=0;i<els.length;i++){
        var e=els[i]; var r=e.getBoundingClientRect();
        if(!r.width||!r.height||r.top>260||r.top<-5) continue;
        var cs=getComputedStyle(e); if(cs.display==='none'||cs.visibility==='hidden') continue;
        var cl=(e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className)||'';
        if(/back|fm-back|home-link/i.test(cl)) return true;
        var tx=(e.textContent||'').trim();
        if(tx.length<40&&/(назад|на главную|главная|на карту|карта|back|home|map|հետ|գլխավոր|քարտեզ|უკან|მთავარ|რუკა|‹|←)/i.test(tx)) return true;
        var h=e.getAttribute&&e.getAttribute('href');
        if(h&&/^(\/|\/index\.html|https?:\/\/[^\/]+\/?)$/.test(h)&&!e.querySelector('img,svg')&&tx) return true;
      }
    }catch(x){}
    return false;
  }
  function send(){ try{ window.ReactNativeWebView.postMessage(JSON.stringify({t:'page',title:document.title||'',url:location.href,ownBack:ownBack()})); }catch(e){} }
  send(); setTimeout(send,800); setTimeout(send,2000);
  /* «Назад» сайта на первой странице поверх карты — закрыть её и вернуться к карте */
  try{ var _b=history.back.bind(history); history.back=function(){ if(history.length<=1){ try{window.ReactNativeWebView.postMessage(JSON.stringify({t:'close'}));}catch(e){} } else { _b(); } }; }catch(e){}
  var _p=history.pushState; history.pushState=function(){ _p.apply(this,arguments); setTimeout(send,300); };
  window.addEventListener('popstate',function(){ setTimeout(send,300); });
  document.documentElement.classList.add('fm-app');
})();
true;`;

/* ================================================================== */
export default function App() {
  const [ready, setReady] = useState(false);
  const [country, setCountry] = useState<Country | null>(null);
  const [lang, setLang] = useState<Lang>('ru');
  const [pickCountry, setPickCountry] = useState<CountryKey | null>(null);
  const [tab, setTab] = useState<'site' | 'favs' | 'more'>('site');
  const [favs, setFavs] = useState<Record<string, Fav[]>>({});
  const [pending, setPending] = useState<Record<string, string[]>>({});
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  /* плавная смена страниц: шторка поверх сайта, пока новая страница грузится и рисуется */
  const cover = useRef(new Animated.Value(1)).current;
  const coverTimer = useRef<any>(null);
  const showCover = () => {
    clearTimeout(coverTimer.current);
    Animated.timing(cover, { toValue: 1, duration: 120, useNativeDriver: true }).start();
  };
  const hideCover = () => {
    clearTimeout(coverTimer.current);
    coverTimer.current = setTimeout(
      () => Animated.timing(cover, { toValue: 0, duration: 280, useNativeDriver: true }).start(),
      350
    );
  };
  const [canBack, setCanBack] = useState(false);
  const [page, setPage] = useState<{ url: string; title: string; ownBack?: boolean }>({ url: '', title: '' });
  const [startUrl, setStartUrl] = useState<string>('');
  const [webKey, setWebKey] = useState(0);
  const web = useRef<WebView>(null); // страница поверх карты (объект, кабинет, «О компании»…)
  const mapWeb = useRef<WebView>(null); // карта — живёт всё время, не перезагружается
  const [pageOpen, setPageOpen] = useState(false);
  const [pageUrl, setPageUrl] = useState('');
  const mapCover = useRef(new Animated.Value(1)).current;
  const mapCoverTimer = useRef<any>(null);
  const firstLangRef = useRef<string>(''); // язык сайта, выбранный на первом экране

  const T: Dict = TXT[lang] || TXT.ru;

  /* карта и страницы: карта не перезагружается, страницы открываются поверх неё */
  const openPage = (url: string) => {
    setCanBack(false);
    setPage({ url, title: '' });
    setPageUrl(url + (url.includes('#') ? '' : `#a${Date.now()}`));
    setPageOpen(true);
    setTab('site');
  };
  const closePage = () => {
    setPageOpen(false);
    setPageUrl('');
    setCanBack(false);
    setPage({ url: '', title: '' });
    setTab('site');
  };

  /* загрузка сохранённого */
  useEffect(() => {
    (async () => {
      const [k, l, f, pd] = await Promise.all([
        AsyncStorage.getItem(K_COUNTRY),
        AsyncStorage.getItem(K_LANG),
        AsyncStorage.getItem(K_FAVS),
        AsyncStorage.getItem(K_PENDING),
      ]);
      if (l && (TXT as any)[l]) setLang(l as Lang);
      if (f) setFavs(JSON.parse(f));
      if (pd) setPending(JSON.parse(pd));
      if (k && COUNTRIES[k as CountryKey]) {
        setCountry(COUNTRIES[k as CountryKey]);
        setStartUrl(COUNTRIES[k as CountryKey].site);
      }
      setReady(true);
    })();
    return NetInfo.addEventListener((s) => setOnline(s.isConnected !== false));
  }, []);

  useEffect(() => {
    if (country) registerPush(country);
  }, [country]);

  /* нажатие на уведомление — открыть ссылку */
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = (r.notification.request.content.data as any)?.url;
      if (typeof url === 'string' && url.startsWith('https://')) openUrl(url);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country]);

  /* кнопка «Назад» на Android */
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'site') {
        closePage();
        return true;
      }
      if (pageOpen) {
        if (canBack) web.current?.goBack();
        else closePage();
        return true;
      }
      return false;
    });
    return () => h.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canBack, tab, pageOpen]);

  const saveFavs = async (next: Record<string, Fav[]>) => {
    setFavs(next);
    await AsyncStorage.setItem(K_FAVS, JSON.stringify(next));
  };
  const savePending = async (next: Record<string, string[]>) => {
    setPending(next);
    await AsyncStorage.setItem(K_PENDING, JSON.stringify(next));
  };

  const allFavs = useMemo(
    () =>
      Object.values(favs)
        .flat()
        .sort((a, b) => (b.ts || 0) - (a.ts || 0)),
    [favs]
  );

  /* первый экран: страна, затем язык */
  const finishPick = async (k: CountryKey, l: Lang) => {
    const c = COUNTRIES[k];
    firstLangRef.current = siteCode(c, l);
    await AsyncStorage.multiSet([
      [K_COUNTRY, k],
      [K_LANG, l],
    ]);
    setLang(l);
    setCountry(c);
    setStartUrl(c.site);
    setWebKey((x) => x + 1);
    setPageOpen(false);
    setPageUrl('');
    setTab('site');
    setPickCountry(null);
  };

  const switchCountry = async (k: CountryKey, url?: string) => {
    const c = COUNTRIES[k];
    await AsyncStorage.setItem(K_COUNTRY, k);
    /* язык: если текущий есть на сайте страны — оставляем, иначе местный ↔ местный */
    let l = lang;
    if (!c.langs.includes(l)) l = c.local;
    firstLangRef.current = siteCode(c, l);
    setLang(l);
    await AsyncStorage.setItem(K_LANG, l);
    setCountry(c);
    setStartUrl(c.site);
    setWebKey((x) => x + 1);
    if (url && !isHome(url)) openPage(url);
    else {
      setPageOpen(false);
      setPageUrl('');
      setTab('site');
    }
  };

  const changeLang = async (l: Lang) => {
    if (!country) return;
    setLang(l);
    await AsyncStorage.setItem(K_LANG, l);
    const code = siteCode(country, l);
    const js = `try{localStorage.setItem('fm-site-lang',${JSON.stringify(code)});}catch(e){} location.reload(); true;`;
    mapWeb.current?.injectJavaScript(js);
    if (pageOpen) web.current?.injectJavaScript(js);
    setTab('site');
  };

  const openUrl = (url: string) => {
    const c = countryByHost(hostOf(url));
    if (c && country && c.key !== country.key) {
      switchCountry(c.key, url);
      return;
    }
    if (isHome(url)) closePage();
    else openPage(url);
  };

  const removeFav = async (f: Fav) => {
    const h = hostOf(f.u);
    const next = { ...favs, [h]: (favs[h] || []).filter((x) => x.u !== f.u) };
    await saveFavs(next);
    if (country && h === country.host) {
      const js = `window.fmFavRemove && window.fmFavRemove(${JSON.stringify(f.u)}); true;`;
      mapWeb.current?.injectJavaScript(js);
      if (pageOpen) web.current?.injectJavaScript(js);
    } else {
      await savePending({ ...pending, [h]: [...(pending[h] || []), f.u] });
    }
  };

  /* сообщения с сайта */
  const onMessage = (e: any, fromPage = false) => {
    let m: any;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (!m || !m.t) return;
    if (m.t === 'page') {
      if (fromPage) setPage({ url: m.url, title: m.title, ownBack: !!m.ownBack });
    } else if (m.t === 'close') {
      if (fromPage) closePage();
    }
    else if (m.t === 'favs' && Array.isArray(m.list) && country) {
      const h = country.host;
      const drop = pending[h] || [];
      const list: Fav[] = m.list.filter((f: Fav) => f && f.u && !drop.includes(f.u));
      saveFavs({ ...favs, [h]: list });
    } else if (m.t === 'lang' && (TXT as any)[m.l]) {
      if (m.l !== lang) {
        setLang(m.l);
        AsyncStorage.setItem(K_LANG, m.l);
      }
    } else if (m.t === 'share' && m.url) {
      Share.share(
        Platform.OS === 'ios' ? { url: m.url, message: m.title || '' } : { message: `${m.title || ''}\n${m.url}`.trim() }
      ).catch(() => {});
    } else if (m.t === 'openFavs') setTab('favs');
    else if (m.t === 'haptic') Haptics.selectionAsync().catch(() => {});
  };

  /* применить отложенные удаления избранного после загрузки страницы */
  const onLoadEnd = () => {
    setLoading(false);
    hideCover();
  };
  const onMapLoadEnd = () => {
    clearTimeout(mapCoverTimer.current);
    mapCoverTimer.current = setTimeout(
      () => Animated.timing(mapCover, { toValue: 0, duration: 320, useNativeDriver: true }).start(),
      450
    );
    if (!country) return;
    const drop = pending[country.host];
    if (drop && drop.length) {
      mapWeb.current?.injectJavaScript(
        `(function(){var a=${JSON.stringify(drop)};a.forEach(function(u){window.fmFavRemove&&window.fmFavRemove(u)});})(); true;`
      );
      const next = { ...pending };
      delete next[country.host];
      savePending(next);
    }
  };

  /* куда можно уходить внутри приложения, что открывать снаружи */
  const route = (req: { url: string; isTopFrame?: boolean }, onMap: boolean) => {
      const u = req.url;
      if (!country) return false;
      if (u.startsWith('about:') || u.startsWith('data:') || u.startsWith('blob:')) return true;
      if (req.isTopFrame !== false && sameSite(u, country)) {
        /* с карты любая страница сайта открывается поверх неё; со страницы «на главную» — назад к карте */
        if (onMap && !isHome(u)) {
          openPage(u);
          return false;
        }
        if (!onMap && isHome(u)) {
          closePage();
          return false;
        }
      }
      if (/^(tel|mailto|sms|whatsapp|viber|tg|geo|intent|maps|comgooglemaps):/i.test(u)) {
        Linking.openURL(u).catch(() => {});
        return false;
      }
      if (sameSite(u, country)) return true;
      const other = countryByHost(hostOf(u));
      if (other) {
        switchCountry(other.key, u);
        return false;
      }
      Linking.openURL(u).catch(() => {});
      return false;
  };
  const onShouldStartMap = (req: any) => route(req, true);
  const onShouldStart = (req: any) => route(req, false);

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

  /* первый запуск: страна → язык */
  if (!country) {
    const pc = pickCountry ? COUNTRIES[pickCountry] : null;
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[s.fill, { backgroundColor: '#000' }]}>
          <StatusBar style="light" />
          <View style={s.pickWrap}>
            <Image source={require('./assets/logo-white.png')} style={s.pickLogo} resizeMode="contain" />
            {!pc ? (
              <>
                <Text style={s.pickHint}>Выберите страну · Choose country</Text>
                {(['am', 'ge'] as CountryKey[]).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setPickCountry(k)}
                    style={({ pressed }) => [s.pickBtn, pressed && { opacity: 0.8 }]}
                  >
                    <Text style={s.pickFlag}>{COUNTRIES[k].flag}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.pickTitle}>{k === 'am' ? 'Հայաստան · Армения' : 'საქართველო · Грузия'}</Text>
                      <Text style={s.pickSub}>
                        {k === 'am' ? 'Armenia' : 'Georgia'} · {COUNTRIES[k].host}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color="#fff" />
                  </Pressable>
                ))}
              </>
            ) : (
              <>
                <Text style={s.pickHint}>
                  {pc.flag} Язык · Language · {pc.key === 'am' ? 'Լեզու' : 'ენა'}
                </Text>
                {pc.langs.map((l) => (
                  <Pressable
                    key={l}
                    onPress={() => finishPick(pc.key, l)}
                    style={({ pressed }) => [s.pickBtn, pressed && { opacity: 0.8 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={s.pickTitle}>{LANG_NAME[l]}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={22} color="#fff" />
                  </Pressable>
                ))}
                <Pressable onPress={() => setPickCountry(null)} style={{ alignSelf: 'center', padding: 12 }}>
                  <Text style={s.pickFoot}>‹ {pc.key === 'am' ? 'Back · Назад' : 'Back · Назад'}</Text>
                </Pressable>
              </>
            )}
            <Text style={s.pickFoot}>Страну и язык можно сменить в любой момент</Text>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const call = () => Linking.openURL(`tel:${country.phone}`).catch(() => {});
  const wa = () =>
    Linking.openURL(`https://wa.me/${country.whatsapp}?text=${encodeURIComponent(T.waHello)}`).catch(() => {});

  /* «Объекты», «Назад» и свайп вправо — всегда на карту */
  const goMap = () => closePage();
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => g.dx > 18 && Math.abs(g.dy) < Math.abs(g.dx) * 0.6,
    onPanResponderRelease: (_e, g) => {
      if (g.dx > 70 && Math.abs(g.dy) < 80) goMap();
    },
  });
  const BackBar = () => (
    <Pressable onPress={goMap} hitSlop={10} style={({ pressed }) => [s.topBack, pressed && { opacity: 0.6 }]}>
      <Ionicons name="chevron-back" size={22} color={C.ink} />
      <Text style={s.topBackTxt}>{T.back}</Text>
    </Pressable>
  );

  const onOwner = pageOpen && /\/owner/.test(pathOf(page.url));
  const active: 'home' | 'favs' | 'add' | 'more' =
    tab === 'favs' ? 'favs' : tab === 'more' ? 'more' : onOwner ? 'add' : 'home';
  const showBack = tab === 'site' && pageOpen && !hasOwnBack(page.url) && !page.ownBack;

  /* скрипт до загрузки: язык, выбранный в приложении, — один раз для каждого сайта */
  const BEFORE = `(function(){try{var k='fm-app-lang-set';if(!localStorage.getItem(k)){var l=${JSON.stringify(
    firstLangRef.current || siteCode(country, lang)
  )};localStorage.setItem('fm-site-lang',l);localStorage.setItem(k,'1');}}catch(e){}})();true;`;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[s.fill, { backgroundColor: C.card }]} edges={['top']}>
        <StatusBar style="dark" />

        {/* Карта — загружается один раз и остаётся в памяти; страницы открываются поверх неё */}
        <View style={[s.fill, tab !== 'site' && s.hidden]}>
          {online ? (
            <View style={s.fill}>
              <WV
                key={`map-${country.key}-${webKey}`}
                ref={mapWeb}
                source={{ uri: startUrl }}
                style={s.fill}
                applicationNameForUserAgent={APP_UA}
                injectedJavaScriptBeforeContentLoaded={BEFORE}
                injectedJavaScript={INJECT}
                geolocationEnabled
                javaScriptEnabled
                domStorageEnabled
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                setSupportMultipleWindows={false}
                allowsInlineMediaPlayback
                mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
                mediaPlaybackRequiresUserAction
                allowFileAccess
                originWhitelist={['https://*', 'http://*', 'tel:*', 'mailto:*', 'whatsapp:*']}
                onFileDownload={({ nativeEvent }: any) => Linking.openURL(nativeEvent.downloadUrl).catch(() => {})}
                onMessage={(e: any) => onMessage(e, false)}
                onShouldStartLoadWithRequest={onShouldStartMap}
                onLoadEnd={onMapLoadEnd}
                pullToRefreshEnabled
                renderError={() => <Offline T={T} onRetry={() => mapWeb.current?.reload()} />}
              />
              <Animated.View pointerEvents="none" style={[s.cover, { opacity: mapCover }]}>
                <ActivityIndicator color={C.ink} />
              </Animated.View>

              {pageOpen && !!pageUrl && (
                <View style={[s.fill, s.layer]}>
                  <WV
                    key={`page-${country.key}-${webKey}`}
                    ref={web}
                    source={{ uri: pageUrl }}
                    style={s.fill}
                    applicationNameForUserAgent={APP_UA}
                    injectedJavaScriptBeforeContentLoaded={BEFORE}
                    injectedJavaScript={INJECT}
                    geolocationEnabled
                    javaScriptEnabled
                    domStorageEnabled
                    sharedCookiesEnabled
                    thirdPartyCookiesEnabled
                    setSupportMultipleWindows={false}
                    allowsInlineMediaPlayback
                    mediaCapturePermissionGrantType="grantIfSameHostElsePrompt"
                    mediaPlaybackRequiresUserAction
                    allowFileAccess
                    originWhitelist={['https://*', 'http://*', 'tel:*', 'mailto:*', 'whatsapp:*']}
                    onFileDownload={({ nativeEvent }: any) => Linking.openURL(nativeEvent.downloadUrl).catch(() => {})}
                    onMessage={(e: any) => onMessage(e, true)}
                    onShouldStartLoadWithRequest={onShouldStart}
                    onNavigationStateChange={onNav}
                    onLoadStart={() => {
                      setLoading(true);
                      showCover();
                    }}
                    onLoadEnd={onLoadEnd}
                    allowsBackForwardNavigationGestures
                    pullToRefreshEnabled
                    renderError={() => <Offline T={T} onRetry={() => web.current?.reload()} />}
                  />
                  <Animated.View pointerEvents="none" style={[s.cover, { opacity: cover }]}>
                    <ActivityIndicator color={C.ink} />
                  </Animated.View>
                </View>
              )}
            </View>
          ) : (
            <Offline T={T} onRetry={() => NetInfo.refresh()} />
          )}
          {showBack && (
            <Pressable
              onPress={() => (canBack ? web.current?.goBack() : closePage())}
              style={({ pressed }) => [s.backBtn, pressed && { opacity: 0.85 }]}
              hitSlop={8}
            >
              <Ionicons name="chevron-back" size={20} color={C.ink} />
              <Text style={s.backTxt}>{T.back}</Text>
            </Pressable>
          )}
        </View>

        {tab === 'favs' && (
          <View style={[s.fill, { backgroundColor: C.bg }]} {...swipe.panHandlers}>
            <BackBar />
            <Text style={[s.h1, { paddingTop: 4 }]}>{T.favs}</Text>
            {allFavs.length === 0 ? (
              <View style={s.emptyBox}>
                <Ionicons name="heart-outline" size={42} color={C.mute} />
                <Text style={[s.empty, { textAlign: 'center', marginTop: 12 }]}>{T.favsEmpty}</Text>
              </View>
            ) : (
              <FlatList
                data={allFavs}
                keyExtractor={(f) => f.u}
                contentContainerStyle={{ padding: 16, gap: 10 }}
                renderItem={({ item }) => {
                  const fc = countryByHost(hostOf(item.u));
                  return (
                    <Pressable
                      style={({ pressed }) => [s.favRow, pressed && { opacity: 0.9 }]}
                      onPress={() => openUrl(item.u)}
                      onLongPress={() =>
                        Alert.alert(T.removeQ, item.t || '', [
                          { text: T.cancel, style: 'cancel' },
                          { text: T.remove, style: 'destructive', onPress: () => removeFav(item) },
                        ])
                      }
                    >
                      {item.i ? (
                        <Image source={{ uri: item.i }} style={s.favImg} />
                      ) : (
                        <View style={[s.favImg, s.center]}>
                          <Ionicons name="business-outline" size={26} color={C.mute} />
                        </View>
                      )}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.favTitle} numberOfLines={1}>
                          {item.t || item.u}
                        </Text>
                        {!!item.a && (
                          <Text style={s.favSub} numberOfLines={1}>
                            {item.a}
                          </Text>
                        )}
                        <Text style={s.favPrice} numberOfLines={1}>
                          {fc ? fc.flag + ' ' : ''}
                          {item.p || ''}
                        </Text>
                      </View>
                      <Pressable
                        hitSlop={10}
                        onPress={() =>
                          Alert.alert(T.removeQ, item.t || '', [
                            { text: T.cancel, style: 'cancel' },
                            { text: T.remove, style: 'destructive', onPress: () => removeFav(item) },
                          ])
                        }
                      >
                        <Ionicons name="heart" size={24} color={C.gold} />
                      </Pressable>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>
        )}

        {tab === 'more' && (
          <View style={[s.fill, { backgroundColor: C.bg }]} {...swipe.panHandlers}>
            <BackBar />
            <FlatList
              data={[0]}
              keyExtractor={() => 'more'}
              contentContainerStyle={{ padding: 20, paddingTop: 8 }}
              renderItem={() => (
                <View>
                  {(
                    [
                      ['person-circle-outline', T.account, `${country.site}/owner/`],
                      ['business-outline', T.projects, `${country.site}/p/${lang}/`],
                      ['information-circle-outline', T.about, `${country.site}/about.html`],
                      ['location-outline', T.contacts, `${country.site}/contacts.html`],
                    ] as [any, string, string][]
                  ).map(([ic, label, url]) => (
                    <Pressable key={url} style={s.row} onPress={() => openUrl(url)}>
                      <Ionicons name={ic} size={21} color={C.ink} />
                      <Text style={s.rowTxt}>{label}</Text>
                      <Ionicons name="chevron-forward" size={18} color={C.mute} />
                    </Pressable>
                  ))}

                  <View style={s.sep} />
                  <Text style={[s.h1, { paddingHorizontal: 0, paddingTop: 0 }]}>
                    {T.contact} · {country.flag} {T[`city_${country.key}` as 'city_am']}
                  </Text>
                  <Pressable style={[s.bigBtn, { backgroundColor: C.call }]} onPress={call}>
                    <Ionicons name="call" size={20} color="#fff" />
                    <Text style={s.bigBtnTxt}>{T.call}</Text>
                  </Pressable>
                  <Pressable style={[s.bigBtn, { backgroundColor: C.green }]} onPress={wa}>
                    <Ionicons name="logo-whatsapp" size={20} color="#fff" />
                    <Text style={s.bigBtnTxt}>{T.wa}</Text>
                  </Pressable>

                  <View style={s.sep} />
                  <Text style={s.small}>{T.country}</Text>
                  <View style={s.chips}>
                    {(['am', 'ge'] as CountryKey[]).map((k) => (
                      <Pressable
                        key={k}
                        onPress={() => k !== country.key && switchCountry(k)}
                        style={[s.chip, country.key === k && s.chipOn]}
                      >
                        <Text style={[s.chipTxt, country.key === k && { color: '#fff' }]}>
                          {COUNTRIES[k].flag} {T[k]}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[s.small, { marginTop: 18 }]}>{T.language}</Text>
                  <View style={s.chips}>
                    {country.langs.map((l) => (
                      <Pressable key={l} onPress={() => l !== lang && changeLang(l)} style={[s.chip, lang === l && s.chipOn]}>
                        <Text style={[s.chipTxt, lang === l && { color: '#fff' }]}>{LANG_NAME[l]}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={s.sep} />
                  <Pressable
                    style={s.row}
                    onPress={() =>
                      Share.share(
                        Platform.OS === 'ios'
                          ? { url: country.site, message: 'Fieldmark' }
                          : { message: `Fieldmark\n${country.site}` }
                      ).catch(() => {})
                    }
                  >
                    <Ionicons name="share-outline" size={20} color={C.ink} />
                    <Text style={s.rowTxt}>{T.shareApp}</Text>
                    <Ionicons name="chevron-forward" size={18} color={C.mute} />
                  </Pressable>
                  <Pressable style={s.row} onPress={() => openUrl(`${country.site}/legal.html`)}>
                    <Ionicons name="document-text-outline" size={20} color={C.ink} />
                    <Text style={s.rowTxt}>{T.rules}</Text>
                    <Ionicons name="chevron-forward" size={18} color={C.mute} />
                  </Pressable>
                  <Text style={[s.small, { marginTop: 18, textAlign: 'center' }]}>
                    Fieldmark · {T.version} {Constants.expoConfig?.version}
                  </Text>
                </View>
              )}
            />
          </View>
        )}

        {/* Нижнее меню */}
        <SafeAreaView edges={['bottom']} style={s.tabs}>
          <Tab
            label={T.home}
            icon={active === 'home' ? 'map' : 'map-outline'}
            active={active === 'home'}
            onPress={() => {
              goMap();
            }}
          />
          <Tab
            label={T.favs}
            icon={active === 'favs' ? 'heart' : 'heart-outline'}
            badge={allFavs.length}
            active={active === 'favs'}
            onPress={() => setTab('favs')}
          />
          <Tab
            label={T.add}
            icon={active === 'add' ? 'add-circle' : 'add-circle-outline'}
            active={active === 'add'}
            onPress={() => {
              if (!onOwner) openPage(country.site + '/owner/');
              else setTab('site');
            }}
          />
          <Tab
            label={T.more}
            icon={active === 'more' ? 'menu' : 'menu-outline'}
            active={active === 'more'}
            onPress={() => setTab('more')}
          />
        </SafeAreaView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Tab(p: { label: string; icon: any; active: boolean; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={p.onPress} style={s.tab} hitSlop={6}>
      <Ionicons name={p.icon} size={23} color={p.active ? C.ink : '#9A9AA3'} />
      <Text style={[s.tabLbl, p.active && { color: C.ink, fontWeight: '700' }]} numberOfLines={1}>
        {p.label}
      </Text>
      {!!p.badge && (
        <View style={s.badge}>
          <Text style={s.badgeTxt}>{p.badge > 99 ? '99+' : p.badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Offline({ onRetry, T }: { onRetry: () => void; T: Dict }) {
  return (
    <View style={[s.fill, s.center, { backgroundColor: C.bg, padding: 32 }]}>
      <Ionicons name="cloud-offline-outline" size={44} color={C.mute} />
      <Text style={[s.h1, { textAlign: 'center' }]}>{T.offline}</Text>
      <Text style={[s.empty, { textAlign: 'center' }]}>{T.offlineHint}</Text>
      <Pressable style={[s.bigBtn, { backgroundColor: C.ink, alignSelf: 'stretch' }]} onPress={onRetry}>
        <Text style={s.bigBtnTxt}>{T.retry}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', width: 0, height: 0, opacity: 0 },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  loader: {
    position: 'absolute', top: 12, alignSelf: 'center', backgroundColor: '#fff', borderRadius: 20,
    padding: 8, borderWidth: 1, borderColor: C.line,
  },
  backBtn: {
    position: 'absolute', left: 12, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 2,
    backgroundColor: '#fff', borderRadius: 22, paddingVertical: 8, paddingLeft: 8, paddingRight: 14,
    borderWidth: 1, borderColor: C.line, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  backTxt: { fontSize: 15, fontWeight: '600', color: C.ink },
  topBack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingLeft: 10, paddingRight: 14, paddingTop: 10, paddingBottom: 4 },
  topBackTxt: { fontSize: 17, fontWeight: '600', color: C.ink },

  pickWrap: { flex: 1, padding: 24, justifyContent: 'center' },
  pickLogo: { width: '100%', height: 160, marginBottom: 24 },
  pickHint: { color: '#B9B9C0', textAlign: 'center', marginBottom: 20, fontSize: 15 },
  pickBtn: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#232328', borderRadius: 18, padding: 18,
    marginBottom: 12, borderWidth: 1, borderColor: '#33333A',
  },
  pickFlag: { fontSize: 34, marginRight: 14 },
  pickTitle: { color: '#fff', fontSize: 19, fontWeight: '700' },
  pickSub: { color: '#9A9AA3', fontSize: 13, marginTop: 2 },
  pickFoot: { color: '#77777F', textAlign: 'center', marginTop: 12, fontSize: 12 },

  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: '#fff' },
  tab: { flex: 1, alignItems: 'center', paddingTop: 7, paddingBottom: 5 },
  tabLbl: { fontSize: 11, color: '#9A9AA3', marginTop: 2 },
  badge: {
    position: 'absolute', top: 3, right: '26%', backgroundColor: C.gold, borderRadius: 9, minWidth: 18,
    paddingHorizontal: 4, alignItems: 'center',
  },
  badgeTxt: { fontSize: 11, fontWeight: '700', color: C.ink },

  h1: { fontSize: 24, fontWeight: '800', color: C.ink, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  empty: { color: C.mute, fontSize: 15, paddingHorizontal: 16, lineHeight: 21 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, marginBottom: 80 },
  favRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16,
    padding: 10, borderWidth: 1, borderColor: C.line,
  },
  favImg: { width: 68, height: 68, borderRadius: 12, backgroundColor: C.line },
  favTitle: { fontSize: 16, fontWeight: '700', color: C.ink },
  favSub: { fontSize: 13, color: C.mute, marginTop: 3 },
  favPrice: { fontSize: 13, color: C.ink, fontWeight: '700', marginTop: 3 },

  bigBtn: {
    flexDirection: 'row', gap: 10, borderRadius: 16, paddingVertical: 15, alignItems: 'center',
    justifyContent: 'center', marginTop: 12,
  },
  bigBtnTxt: { color: '#fff', fontSize: 17, fontWeight: '700' },
  sep: { height: 1, backgroundColor: C.line, marginVertical: 22 },
  small: { color: C.mute, fontSize: 13, marginBottom: 8 },
  chips: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  chip: {
    borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: '#fff',
  },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipTxt: { fontSize: 15, color: C.ink, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 14, borderWidth: 1, borderColor: C.line, marginBottom: 10,
  },
  rowTxt: { flex: 1, fontSize: 16, color: C.ink, fontWeight: '600' },
});
