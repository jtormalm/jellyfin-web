import createDOMPurify from 'dompurify';
import markdownIt from 'markdown-it';

import { AppFeature } from 'constants/appFeature';
import { ServerConnections } from 'lib/jellyfin-apiclient';

import { appHost } from 'components/apphost';
import appSettings from 'scripts/settings/appSettings';
import dom from 'utils/dom';
import loading from 'components/loading/loading';
import layoutManager from 'components/layoutManager';
import libraryMenu from 'scripts/libraryMenu';
import browser from 'scripts/browser';
import globalize from 'lib/globalize';
import 'components/cardbuilder/card.scss';
import 'elements/emby-checkbox/emby-checkbox';
import Dashboard from 'utils/dashboard';
import toast from 'components/toast/toast';
import { getDefaultBackgroundClass } from 'components/cardbuilder/utils/builder';
import { renderQrCodeSvg } from 'utils/qrCode';

import './login.scss';

const domPurify = createDOMPurify();
domPurify.setConfig({
    // eslint-disable-next-line @typescript-eslint/naming-convention, sonarjs/regex-complexity -- DOMPurify config option; customizes its default regex
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|callto|cid|xmpp|matrix|tg|whatsapp|signal|ircs?):|[^a-z]|[a-z+.-]+(?:[^-a-z+.:]|$))/i
});

const enableFocusTransform = !browser.slow && !browser.edge;

function authenticateUserByName(page, apiClient, url, username, password) {
    loading.show();
    apiClient.authenticateUserByName(username, password).then(function (result) {
        const user = result.User;
        loading.hide();

        onLoginSuccessful(user.Id, result.AccessToken, apiClient, url);
    }, function (response) {
        page.querySelector('#txtManualPassword').value = '';
        loading.hide();

        const UnauthorizedOrForbidden = [401, 403];
        if (UnauthorizedOrForbidden.includes(response.status)) {
            const messageKey = response.status === 401 ? 'MessageInvalidUser' : 'MessageUnauthorizedUser';
            toast(globalize.translate(messageKey));
        } else {
            Dashboard.alert({
                message: globalize.translate('MessageUnableToConnectToServer'),
                title: globalize.translate('HeaderConnectionFailure')
            });
        }
    });
}

function formatQuickConnectCode(code) {
    const clean = String(code || '').replace(/\s+/g, '');
    return clean.length === 6 ? `${clean.slice(0, 3)} ${clean.slice(3)}` : clean;
}

function getQuickConnectShortUrl(code) {
    const host = window.location.host || 'jellyfin.nu';
    const origin = window.location.origin || `https://${host}`;
    return {
        full: `${origin}/${code}`,
        display: `${host}/${code}`
    };
}

function isHomeTarget(url) {
    if (!url || url === '/') return true;
    const normalized = url.replace(/^#/, '');
    if (!/^\/?home(\?|$)/i.test(normalized)) return false;
    return !/[?&]tab=1(&|$)/i.test(normalized);
}

function onLoginSuccessful(id, accessToken, apiClient, url) {
    Dashboard.onServerChanged(id, accessToken, apiClient);
    if (isHomeTarget(url)) {
        window.__appSplash?.show?.();
    }
    Dashboard.navigate(url || 'home');
}

function setActiveTab(context, mode) {
    const card = context.querySelector('.loginCard');
    const pwTab = context.querySelector('.loginTabPassword');
    const qcTab = context.querySelector('.loginTabQuickConnect');
    const isQc = mode === 'quickconnect';

    card.classList.toggle('isQuickConnect', isQc);
    pwTab.classList.toggle('active', !isQc);
    pwTab.setAttribute('aria-selected', String(!isQc));
    qcTab.classList.toggle('active', isQc);
    qcTab.setAttribute('aria-selected', String(isQc));
}

function showManualForm(context, showCancel, focusPassword) {
    context.querySelector('.chkRememberLogin').checked = appSettings.enableAutoLogin();
    context.querySelector('.loginCard').classList.remove('hide');
    context.querySelector('.quickConnectPanel').classList.add('hide');
    context.querySelector('.manualLoginForm').classList.remove('hide');
    context.querySelector('.visualLoginForm').classList.add('hide');
    context.querySelector('.btnManual').classList.add('hide');
    setActiveTab(context, 'password');

    if (focusPassword) {
        context.querySelector('#txtManualPassword').focus();
    } else {
        context.querySelector('#txtManualName').focus();
    }

    if (showCancel) {
        context.querySelector('.btnCancel').classList.remove('hide');
    } else {
        context.querySelector('.btnCancel').classList.add('hide');
    }
}

function loadUserList(context, apiClient, users) {
    let html = '';

    for (const user of users) {
        // TODO move card creation code to Card component
        let cssClass = 'card squareCard scalableCard squareCard-scalable';

        if (layoutManager.tv) {
            cssClass += ' show-focus';

            if (enableFocusTransform) {
                cssClass += ' show-animation';
            }
        }

        const cardBoxCssClass = 'cardBox cardBox-bottompadded';
        html += '<button type="button" class="' + cssClass + '">';
        html += '<div class="' + cardBoxCssClass + '">';
        html += '<div class="cardScalable">';
        html += '<div class="cardPadder cardPadder-square"></div>';
        html += `<div class="cardContent" data-haspw="${user.HasPassword}" data-username="${user.Name}" data-userid="${user.Id}">`;
        let imgUrl;

        if (user.PrimaryImageTag) {
            imgUrl = apiClient.getUserImageUrl(user.Id, {
                width: 300,
                tag: user.PrimaryImageTag,
                type: 'Primary'
            });

            html += '<div class="cardImageContainer coveredImage" style="background-image:url(\'' + imgUrl + "');\"></div>";
        } else {
            html += `<div class="cardImage flex align-items-center justify-content-center ${getDefaultBackgroundClass()}">`;
            html += '<span class="material-icons cardImageIcon person" aria-hidden="true"></span>';
            html += '</div>';
        }

        html += '</div>';
        html += '</div>';
        html += '<div class="cardFooter visualCardBox-cardFooter">';
        html += '<div class="cardText singleCardText cardTextCentered">' + user.Name + '</div>';
        html += '</div>';
        html += '</div>';
        html += '</button>';
    }

    context.querySelector('#divUsers').innerHTML = html;
}

export default function (view, params) {
    function getApiClient() {
        const serverId = params.serverid;

        if (serverId) {
            return ServerConnections.getOrCreateApiClient(serverId);
        }

        return ServerConnections.currentApiClient() || window.ApiClient;
    }

    function getTargetUrl() {
        if (params.url) {
            try {
                return decodeURIComponent(params.url);
            } catch (err) {
                console.warn('[LoginPage] unable to decode url param', params.url, err);
            }
        }

        return '/home';
    }

    const QUICK_CONNECT_MAX_AGE_MS = 4 * 60 * 1000;
    let quickConnectInterval = null;
    let quickConnectActive = false;
    let quickConnectInitPromise = null;
    let quickConnectInitiatedAt = 0;
    let hasPublicUsers = false;

    function stopQuickConnect() {
        quickConnectActive = false;
        if (quickConnectInterval) {
            clearInterval(quickConnectInterval);
            quickConnectInterval = null;
        }
    }

    function prefetchQuickConnect(apiClient, force = false) {
        const isFresh = quickConnectInitPromise && (Date.now() - quickConnectInitiatedAt < QUICK_CONNECT_MAX_AGE_MS);
        if (!force && isFresh) return quickConnectInitPromise;
        quickConnectInitiatedAt = Date.now();
        const initUrl = apiClient.getUrl('/QuickConnect/Initiate');
        quickConnectInitPromise = apiClient.ajax({ type: 'POST', url: initUrl }, true)
            .then(res => res.json())
            .then(json => (json?.Secret && json?.Code ? json : null))
            .catch(() => null);
        return quickConnectInitPromise;
    }

    function showVisualForm() {
        stopQuickConnect();
        view.querySelector('.loginCard').classList.add('hide');
        view.querySelector('.quickConnectPanel').classList.add('hide');
        view.querySelector('.visualLoginForm').classList.remove('hide');
        view.querySelector('.manualLoginForm').classList.add('hide');
        view.querySelector('.btnManual').classList.remove('hide');

        import('components/autoFocuser').then(({ default: autoFocuser }) => {
            autoFocuser.autoFocus(view);
        });
    }

    function showTvSplitLogin(apiClient, targetUrl) {
        const card = view.querySelector('.loginCard');
        card.classList.add('isTvSplit');
        view.querySelector('.loginTabs').classList.add('hide');
        card.classList.remove('hasTabs');
        showManualForm(view, false, false);
        startQuickConnect(apiClient, targetUrl, true);
    }

    function startQuickConnect(apiClient, targetUrl, keepManualVisible = false) {
        stopQuickConnect();
        quickConnectActive = true;

        const panel = view.querySelector('.quickConnectPanel');
        const qrBox = view.querySelector('.quickConnectQrBox');
        const codeEl = view.querySelector('.quickConnectCode');
        const urlEl = view.querySelector('.quickConnectUrl');

        view.querySelector('.loginCard').classList.remove('hide');
        if (!keepManualVisible) {
            view.querySelector('.manualLoginForm').classList.add('hide');
        }
        view.querySelector('.visualLoginForm').classList.add('hide');
        view.querySelector('.btnManual').classList.add('hide');
        panel.classList.remove('hide');
        if (!keepManualVisible) {
            setActiveTab(view, 'quickconnect');
        }

        codeEl.textContent = '--- ---';
        urlEl.textContent = `${window.location.host || 'jellyfin.nu'}/...`;
        qrBox.innerHTML = '';

        const initPromise = prefetchQuickConnect(apiClient);
        initPromise.then(function (json) {
            if (!quickConnectActive) return;
            if (!json?.Secret || !json?.Code) {
                quickConnectInitPromise = null;
                stopQuickConnect();
                showManualForm(view, hasPublicUsers, false);
                Dashboard.alert({
                    message: globalize.translate('QuickConnectNotActive'),
                    title: globalize.translate('HeaderError')
                });
                return;
            }

            const shortUrl = getQuickConnectShortUrl(json.Code);
            codeEl.textContent = formatQuickConnectCode(json.Code);
            urlEl.textContent = shortUrl.display;
            try {
                qrBox.innerHTML = renderQrCodeSvg(shortUrl.full);
            } catch (err) {
                console.error('[QuickConnect] QR render failed', err);
            }

            const connectUrl = apiClient.getUrl('/QuickConnect/Connect?Secret=' + encodeURIComponent(json.Secret));
            quickConnectInterval = setInterval(function () {
                if (!quickConnectActive) {
                    stopQuickConnect();
                    return;
                }
                apiClient.getJSON(connectUrl).then(async function (data) {
                    if (!quickConnectActive || !data.Authenticated) {
                        return;
                    }
                    stopQuickConnect();
                    quickConnectInitPromise = null;
                    const result = await apiClient.quickConnect(data.Secret);
                    onLoginSuccessful(result.User.Id, result.AccessToken, apiClient, targetUrl);
                }, function (e) {
                    if (!quickConnectActive) return;
                    console.debug('[QuickConnect] poll failed (likely expired), refreshing code', e);
                    quickConnectInitPromise = null;
                    prefetchQuickConnect(apiClient, true);
                    startQuickConnect(apiClient, targetUrl, keepManualVisible);
                });
            }, 3000);
        });
    }

    view.querySelector('#divUsers').addEventListener('click', function (e) {
        const card = dom.parentWithClass(e.target, 'card');
        const cardContent = card ? card.querySelector('.cardContent') : null;

        if (cardContent) {
            const context = view;
            const id = cardContent.getAttribute('data-userid');
            const name = cardContent.getAttribute('data-username');
            const haspw = cardContent.getAttribute('data-haspw');

            if (id === 'manual') {
                context.querySelector('#txtManualName').value = '';
                showManualForm(context, true);
            } else if (haspw == 'false') {
                authenticateUserByName(context, getApiClient(), getTargetUrl(), name, '');
            } else {
                context.querySelector('#txtManualName').value = name;
                context.querySelector('#txtManualPassword').value = '';
                showManualForm(context, true, true);
            }
        }
    });
    view.querySelector('.manualLoginForm').addEventListener('submit', function (e) {
        appSettings.enableAutoLogin(view.querySelector('.chkRememberLogin').checked);
        authenticateUserByName(view, getApiClient(), getTargetUrl(), view.querySelector('#txtManualName').value, view.querySelector('#txtManualPassword').value);
        e.preventDefault();
        return false;
    });
    view.querySelector('.btnForgotPassword').addEventListener('click', function () {
        Dashboard.navigate('forgotpassword');
    });
    view.querySelector('.btnCancel').addEventListener('click', showVisualForm);
    view.querySelector('.loginTabPassword').addEventListener('click', function () {
        stopQuickConnect();
        showManualForm(view, hasPublicUsers, false);
    });
    view.querySelector('.loginTabQuickConnect').addEventListener('click', function () {
        if (!quickConnectActive) {
            startQuickConnect(getApiClient(), getTargetUrl());
        }
    });
    view.querySelector('.btnQuick').addEventListener('click', function () {
        startQuickConnect(getApiClient(), getTargetUrl());
        return false;
    });
    view.querySelector('.btnManual').addEventListener('click', function () {
        stopQuickConnect();
        view.querySelector('#txtManualName').value = '';
        showManualForm(view, true);
    });
    view.querySelector('.btnSelectServer').addEventListener('click', function () {
        Dashboard.selectServer();
    });

    view.addEventListener('viewshow', function () {
        loading.show();
        libraryMenu.setTransparentMenu(true);

        if (!appHost.supports(AppFeature.MultiServer)) {
            view.querySelector('.btnSelectServer').classList.add('hide');
        }

        const apiClient = getApiClient();
        if (!apiClient) {
            loading.hide();
            view.querySelector('#txtManualName').value = '';
            showManualForm(view, false, false);
            return;
        }

        view.querySelector('.loginTabs').classList.add('hide');
        view.querySelector('.loginCard').classList.remove('hasTabs');
        view.querySelector('.btnQuick').classList.add('hide');

        const quickConnectPromise = layoutManager.tv ?
            apiClient.getQuickConnect('Enabled')
                .then(enabled => {
                    const isEnabled = enabled === true;
                    if (isEnabled) {
                        prefetchQuickConnect(apiClient);
                    }
                    return isEnabled;
                })
                .catch(() => {
                    console.debug('Failed to get QuickConnect status');
                    return false;
                }) :
            Promise.resolve(false);

        Promise.all([ apiClient.getPublicUsers().catch(() => []), quickConnectPromise ]).then(function ([ users, qcEnabled ]) {
            hasPublicUsers = users.length > 0;
            view.querySelector('.loginCard').classList.remove('isTvSplit');
            if (users.length) {
                showVisualForm();
                loadUserList(view, apiClient, users);
            } else if (layoutManager.tv && qcEnabled) {
                showTvSplitLogin(apiClient, getTargetUrl());
            } else {
                view.querySelector('#txtManualName').value = '';
                showManualForm(view, false, false);
            }
        }).finally(function () {
            loading.hide();
        });
        apiClient.getJSON(apiClient.getUrl('Branding/Configuration')).then(function (options) {
            const loginDisclaimer = view.querySelector('.loginDisclaimer');
            const disclaimerContainer = view.querySelector('.loginDisclaimerContainer');
            const disclaimerHtml = domPurify.sanitize(markdownIt({ html: true }).render(options.LoginDisclaimer || ''));

            // eslint-disable-next-line sonarjs/disabled-auto-escaping
            loginDisclaimer.innerHTML = disclaimerHtml;
            if (disclaimerContainer) {
                disclaimerContainer.classList.toggle('hide', !disclaimerHtml.trim());
            }

            for (const elem of loginDisclaimer.querySelectorAll('a')) {
                elem.rel = 'noopener noreferrer';
                elem.target = '_blank';
                elem.classList.add('button-link');
                elem.setAttribute('is', 'emby-linkbutton');

                if (layoutManager.tv) {
                    // Disable links navigation on TV
                    elem.tabIndex = -1;
                }
            }
        });
    });
    view.addEventListener('viewhide', function () {
        stopQuickConnect();
        quickConnectInitPromise = null;
        libraryMenu.setTransparentMenu(false);
    });
}

