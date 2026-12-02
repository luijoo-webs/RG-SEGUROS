"""Plantillas de correo de Supabase Auth en español con la marca RG.

Uso: python supabase/correos/generar.py  -> escribe los .html de esta carpeta.
Se pegan en Supabase -> Authentication -> Emails -> Templates (asunto y cuerpo).
{{ .ConfirmationURL }} y {{ .Email }} los reemplaza Supabase al enviar.
"""
from pathlib import Path

LOGO = "https://luijoo-webs.github.io/RG-SEGUROS/assets/logo-rg.png"  # cambiar al dominio final cuando se publique

BASE = """<div style="background:#f4f5f9;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#111633">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0f1a45;padding:18px 28px;color:#ffffff;font-size:13px;letter-spacing:3px;text-transform:uppercase;font-weight:bold"><img src="{logo}" width="44" height="44" alt="RG" style="vertical-align:middle;border-radius:50%;background:#ffffff;margin-right:12px">RG Asesorías y Seguros</td></tr>
<tr><td style="padding:32px 28px">
  <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#111633">{titulo}</h1>
  <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#353b57">{texto}</p>
  <p style="margin:0 0 24px"><a href="{{{{ .ConfirmationURL }}}}" style="display:inline-block;background:#f7dc29;color:#111633;padding:14px 28px;border-radius:999px;font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;text-decoration:none">{boton}</a></p>
  <p style="margin:0;font-size:13px;line-height:1.6;color:#646a82">{nota}</p>
</td></tr>
<tr><td style="background:#0a1233;padding:16px 28px;font-size:12px;line-height:1.6;color:#aab1cf">RG Asesorías y Seguros Ltda. · Valledupar, Cesar<br>WhatsApp 316 526 8039 · Comercial@rgasesoriasyseguros.com.co</td></tr>
</table></div>
"""

PLANTILLAS = {
    # archivo: (asunto, título, texto, botón, nota)
    "confirmar-cuenta": ("Confirma tu cuenta en RG Asesorías y Seguros", "Confirma tu correo",
                         "Gracias por crear tu cuenta. Confirma que este correo es tuyo para ver el estado de tus solicitudes y hablar con tu asesor.",
                         "Confirmar mi cuenta", "Si no creaste una cuenta en RG Asesorías y Seguros, ignora este mensaje."),
    "recuperar-clave": ("Restablece tu contraseña · RG Asesorías y Seguros", "Restablece tu contraseña",
                        "Recibimos una solicitud para cambiar la contraseña de tu cuenta. Haz clic en el botón para crear una nueva.",
                        "Crear nueva contraseña", "Si no pediste este cambio, ignora este mensaje: tu contraseña sigue igual."),
    "enlace-acceso": ("Tu enlace para ingresar · RG Asesorías y Seguros", "Ingresa a tu cuenta",
                      "Usa este botón para ingresar a Mi cuenta. El enlace funciona una sola vez y vence pronto.",
                      "Ingresar", "Si no pediste ingresar, ignora este mensaje."),
    "cambio-correo": ("Confirma tu nuevo correo · RG Asesorías y Seguros", "Confirma tu nuevo correo",
                      "Pediste cambiar el correo de tu cuenta. Confirma que esta nueva dirección es tuya.",
                      "Confirmar correo", "Si no pediste este cambio, escríbenos por WhatsApp al 316 526 8039."),
    "invitacion": ("Te invitaron a RG Asesorías y Seguros", "Bienvenido al equipo",
                   "Te crearon una cuenta en el panel de RG Asesorías y Seguros. Activa tu cuenta y crea tu contraseña.",
                   "Activar mi cuenta", "Si no esperabas esta invitación, ignora este mensaje."),
}

if __name__ == "__main__":
    aqui = Path(__file__).parent
    for nombre, (asunto, titulo, texto, boton, nota) in PLANTILLAS.items():
        html = BASE.format(logo=LOGO, titulo=titulo, texto=texto, boton=boton, nota=nota)
        assert "{{ .ConfirmationURL }}" in html
        (aqui / f"{nombre}.html").write_text(f"<!-- Asunto: {asunto} -->\n" + html, encoding="utf-8")
        print("ok", nombre)
