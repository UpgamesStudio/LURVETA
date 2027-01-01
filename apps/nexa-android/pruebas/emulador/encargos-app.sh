# Lo del tramo 45 (encargos dentro de la app pública), repetido para saber por qué a veces dice que no hay internet. MODO=dns: como el 45, con un DNS privado que no existe. MODO=cortafuegos: sin nombres de internet,
# pero sin tocar el ajuste de DNS privado. Cada vez que abre la app se apunta a qué servidor habla, con qué red y si la app llega a él.
QUIEN=com.lurveta.nexa.app; CUAL=Nexa-publica.apk; B="am broadcast -n $QUIEN/com.lurveta.nexa.PruebaOrden"; export NEXA_PLAN=avanzado
mira_red() {
  echo "RED $1 $(date -u +%H:%M:%S) · servidor guardado: $($ADB shell "run-as $QUIEN cat shared_prefs/nexa.xml" 2>/dev/null | grep -oE 'api_prueba">[^<]*' | tr -d '\r') · por defecto: $($ADB shell dumpsys connectivity | grep -m1 'Active default network' | tr -d '\r')"
  echo "RED $1 la app llega: $($ADB shell "run-as $QUIEN curl -s -o /dev/null -m 6 -w '%{http_code} %{errormsg}' http://10.0.2.2:8787/nexus/app/plan" 2>&1 | tr -d '\r' | head -1) · adb llega: $($ADB shell "curl -s -o /dev/null -m 6 -w '%{http_code} %{errormsg}' http://10.0.2.2:8787/nexus/app/plan" 2>&1 | tr -d '\r' | head -1) · afuera: $(curl -s -o /dev/null -m 6 -w '%{http_code}' http://localhost:8787/nexus/app/plan)"
  $ADB shell dumpsys connectivity | grep -E 'NetworkAgentInfo\{' | sed -E 's/.*ni\{([^}]*)\}.*Policies : ([^;]*);.*/RED    \1 \2/' | cut -c1-200 | head -3
}
sed -e 's/^abre_app() {/abre_app_() {/' -e "s/^en_la_app() .*/en_la_app() { mira_red antes; gancho \"--es web 'escribe:\$1'\" 6; mira_red después; }/" "$DIR/tramo-40.sh" > "$RUNNER_TEMP/t40.sh"
python3 - "$RUNNER_TEMP/t40.sh" "$MODO" <<'P'
import sys; p,m=sys.argv[1:]; s=open(p).read(); i=s.index("abre_app_() {"); j=s.index("\n}\n",i)+3; s=s[:j]+"abre_app() { abre_app_; mira_red abierta; }\n"+s[j:]
if m=="cortafuegos":
    a="$ADB shell settings put global private_dns_mode hostname; $ADB shell settings put global private_dns_specifier sin-nombres.invalid; sleep 3"; assert a in s
    s=s.replace(a,"$ADB shell settings put global private_dns_mode off; for q in iptables ip6tables; do for r in udp tcp; do $ADB shell \"$q -I OUTPUT -p $r --dport 53 -j REJECT; $q -I OUTPUT -p $r --dport 853 -j REJECT; $q -I OUTPUT -p $r --dport 443 -j REJECT\"; done; done; sleep 3; echo \"reglas: $($ADB shell iptables -L OUTPUT -n | grep -c REJECT)\"")
open(p,"w").write(s)
P
. "$RUNNER_TEMP/t40.sh"
# La razón de cada cierre de Nexa: un bloqueo o falta de memoria no deja excepción. Los que pide la propia prueba salen como USER REQUESTED
$ADB shell dumpsys activity exit-info $QUIEN | grep -E "reason=" | sed "s/^ */CIERRE /" | cut -c1-260 | head -40; echo "CIERRES de más: $($ADB shell dumpsys activity exit-info $QUIEN | grep "process=$QUIEN reason=" | grep -vcE "USER REQUESTED|PACKAGE UPDATED")"
