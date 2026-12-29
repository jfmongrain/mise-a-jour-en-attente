// SPDX-FileCopyrightText: 2026 jfmongrain
// SPDX-License-Identifier: GPL-2.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {Extension, InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageList from 'resource:///org/gnome/shell/ui/messageList.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

const CHECK_INTERVAL_SECONDS = 15 * 60;

// « bootc status » exige les droits root. On regarde donc le marqueur que bootc
// dépose quand une image est en attente (« staged »). /run est vidé à chaque
// démarrage : le marqueur disparaît de lui-même après le redémarrage.
const STAGED_MARKERS = [
    '/run/composefs/staged-deployment', // bootc, backend composefs (Bluefin Dakota)
    '/run/ostree/staged-deployment', // bootc, backend ostree
];

export default class PendingUpdateExtension extends Extension {
    enable() {
        this._injections = new InjectionManager();
        this._makeUnclosable();
        this._pinToTop();

        this._cancellable = new Gio.Cancellable();
        this._check();
        this._timerId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT, CHECK_INTERVAL_SECONDS, () => {
                this._check();
                return GLib.SOURCE_CONTINUE;
            });
    }

    disable() {
        this._cancellable.cancel();
        this._cancellable = null;

        GLib.source_remove(this._timerId);
        this._timerId = null;

        this._hide();

        this._injections.clear();
        this._injections = null;
        // this._seen est conservé : GNOME désactive les extensions au
        // verrouillage, et la bannière ne doit pas resurgir à chaque déverrouillage.
    }

    // _makeUnclosable() et _pinToTop() remplacent des méthodes internes de GNOME
    // Shell : à revérifier à chaque nouvelle version majeure avant de l'ajouter
    // à « shell-version ».

    // Rend notre notification, et elle seule, impossible à fermer.
    _makeUnclosable() {
        const isOurs = source => !!source && source === this._source;

        // Touches Suppr et Retour arrière.
        this._injections.overrideMethod(
            MessageList.NotificationMessage.prototype, 'canClose',
            original => function () {
                return !isOurs(this.notification?.source) && original.call(this);
            });

        // Bouton « Effacer » de la liste.
        this._injections.overrideMethod(
            MessageList.NotificationMessageGroup.prototype, 'canClose',
            original => function () {
                return !isOurs(this.source) && original.call(this);
            });

        // GNOME décide d'afficher le bouton de fermeture avant de savoir de
        // quelle notification il s'agit : il faut donc le masquer après coup,
        // dans la liste...
        this._injections.overrideMethod(
            MessageList.NotificationMessageGroup.prototype, '_addNotification',
            original => function (notification) {
                original.call(this, notification);
                if (isOurs(notification.source)) {
                    const message = this._notificationToMessage.get(notification);
                    message._header.closeButton.visible = false;
                }
            });

        // ... et dans la bannière surgissante.
        this._injections.overrideMethod(
            MessageTray.MessageTray.prototype, '_showNotification',
            original => function () {
                original.call(this);
                if (isOurs(this._notification?.source) && this._banner)
                    this._banner._header.closeButton.visible = false;
            });
    }

    // Garde notre notification en tête de liste, avant les lecteurs multimédias
    // et les notifications urgentes. L'ordre affiché est celui de « messages ».
    _pinToTop() {
        const getOurGroup = view =>
            view._notificationSourceToGroup.get(this._source);

        const override = original => function (message, index) {
            const ours = getOurGroup(this);
            if (message === ours) {
                original.call(this, message, 0);
                return;
            }

            const position = this.messages.indexOf(ours);
            if (position > 0) {
                // Un déplacement animé a pu passer devant : on reprend la tête.
                this.messages.splice(position, 1);
                this.messages.unshift(ours);
                this.queue_relayout();
            }

            // GNOME calcule l'index sans tenir compte de notre place réservée.
            original.call(this, message, position >= 0 ? index + 1 : index);
        };

        for (const method of ['_addMessageAtIndex', '_moveMessage']) {
            this._injections.overrideMethod(
                MessageList.MessageView.prototype, method, override);
        }
    }

    async _check() {
        const cancellable = this._cancellable;
        const results = await Promise.all(
            STAGED_MARKERS.map(path => this._isStaged(path, cancellable)));

        if (cancellable.is_cancelled())
            return;

        if (results.includes(true)) {
            this._show();
        } else {
            this._hide();
            this._seen = false;
        }
    }

    _isStaged(path, cancellable) {
        return new Promise(resolve => {
            const file = Gio.File.new_for_path(path);
            file.load_contents_async(cancellable, (_file, result) => {
                let contents;
                try {
                    [, contents] = file.load_contents_finish(result);
                } catch (e) {
                    if (e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND) ||
                        e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) {
                        resolve(false);
                        return;
                    }
                    // Le marqueur peut exister sans être lisible par l'utilisateur.
                    const exists = file.query_exists(null);
                    if (!exists)
                        console.warn(`${this.uuid}: ${path}: ${e.message}`);
                    resolve(exists);
                    return;
                }

                try {
                    // Image téléchargée seulement (« --download-only ») : elle ne
                    // sera pas installée au redémarrage.
                    const staged = JSON.parse(new TextDecoder().decode(contents));
                    resolve(staged.finalization_locked !== true);
                } catch {
                    // Le marqueur ostree n'est pas du JSON : sa présence suffit.
                    resolve(true);
                }
            });
        });
    }

    _show() {
        if (this._source)
            return;

        const source = new MessageTray.Source({
            title: this.gettext('System Update'),
            iconName: 'software-update-available-symbolic',
        });
        this._source = source;

        // Si autre chose la supprime malgré tout, la prochaine vérification
        // la réaffichera.
        source.connect('destroy', () => {
            if (this._source === source)
                this._source = null;
        });

        Main.messageTray.add(source);
        const notification = new MessageTray.Notification({
            source,
            title: this.gettext('System update available'),
            body: this.gettext('It will be installed at the next restart.'),
            // Un clic ne ferme pas la notification.
            resident: true,
            // Déjà vue : elle reste dans la liste, sans bannière surgissante ni
            // puce à côté de l'horloge.
            acknowledged: this._seen ?? false,
        });
        // GNOME la marque comme vue quand la bannière s'affiche ou quand la
        // liste est ouverte, ce qui éteint la puce.
        notification.connect('notify::acknowledged', () => {
            this._seen = notification.acknowledged;
        });
        source.addNotification(notification);
    }

    _hide() {
        const source = this._source;
        this._source = null;
        source?.destroy();
    }
}
