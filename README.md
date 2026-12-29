# Mise à jour en attente

[Français](#français) · [English](#english)

## Français

Extension GNOME Shell pour les systèmes basés sur [bootc](https://github.com/bootc-dev/bootc), comme Bluefin. Elle affiche une notification permanente quand une mise à jour système est prête à être installée au prochain redémarrage.

### Fonctionnement

- L'extension est prévenue par le noyau dès qu'une image système est mise en attente. Une vérification de secours a lieu à l'ouverture de session, puis toutes les heures. Elle n'a pas besoin des droits administrateur.
- La notification reste en haut de la liste et ne peut pas être fermée. Elle disparaît après le redémarrage.
- Les images seulement téléchargées (`bootc upgrade --download-only`) sont ignorées, car elles ne s'installent pas au redémarrage.
- Les textes sont en français ou en anglais, selon la langue de GNOME.

### Compatibilité

GNOME 51. L'extension remplace des méthodes internes de GNOME Shell : elle doit être revérifiée à chaque nouvelle version majeure.

Elle est conçue pour Bluefin Dakota (bootc avec composefs). Le backend ostree de bootc est aussi pris en charge, mais n'a pas été testé.

### Installation

```bash
git clone https://github.com/jfmongrain/mise-a-jour-en-attente.git ~/.local/share/gnome-shell/extensions/mise-a-jour-en-attente@zorglubis
```

Fermez la session et rouvrez-la, puis activez l'extension :

```bash
gnome-extensions enable mise-a-jour-en-attente@zorglubis
```

### Dépannage

Si une mise à jour est en attente et que rien ne s'affiche, vérifiez que l'un de ces deux fichiers existe :

```bash
ls -l /run/composefs/staged-deployment /run/ostree/staged-deployment
```

### Traductions

Les textes sont dans `po/`. Après une modification, recompilez la langue concernée, par exemple le français :

```bash
msgfmt po/fr.po -o locale/fr/LC_MESSAGES/mise-a-jour-en-attente.mo
```

## English

GNOME Shell extension for [bootc](https://github.com/bootc-dev/bootc)-based systems such as Bluefin. It shows a persistent notification when a system update is ready to be installed at the next restart.

### How it works

- The kernel notifies the extension as soon as a system image is staged. A fallback check runs at login, then every hour. It does not need administrator rights.
- The notification stays at the top of the list and cannot be closed. It is gone after the restart.
- Images that are only downloaded (`bootc upgrade --download-only`) are ignored, because they are not installed at restart.
- Text is in French or English, depending on the GNOME language.

### Compatibility

GNOME 51. The extension overrides internal GNOME Shell methods, so it must be checked again for each new major version.

It is designed for Bluefin Dakota (bootc with composefs). The bootc ostree backend is also supported, but has not been tested.

### Installation

```bash
git clone https://github.com/jfmongrain/mise-a-jour-en-attente.git ~/.local/share/gnome-shell/extensions/mise-a-jour-en-attente@zorglubis
```

Log out and back in, then enable the extension:

```bash
gnome-extensions enable mise-a-jour-en-attente@zorglubis
```

### Troubleshooting

If an update is staged and nothing appears, check that one of these two files exists:

```bash
ls -l /run/composefs/staged-deployment /run/ostree/staged-deployment
```

### Translations

Strings are in `po/`. After a change, recompile the language, for example French:

```bash
msgfmt po/fr.po -o locale/fr/LC_MESSAGES/mise-a-jour-en-attente.mo
```

## Licence / License

[GPL-2.0-or-later](LICENSE)
