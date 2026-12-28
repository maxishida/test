#!/usr/bin/env python3
"""Sincronização Caju <-> Jarvis web (Max, 29/12/2026).

Fonte única: src/jarvis/sync-data.json, gerado do SUMARIO/CEO/logs.
Uso pela rotina CEO 08:00 JST:
  python3 scripts/sincronizar-dashboard.py --entrada numeros-ceo.json
Entrada: JSON com os mesmos campos de sync-data.json, números reais do
relatório CEO do dia (nunca inventar). Valida, grava sync-data.json nas
duas cópias locais, registra em ~/workspace/jarvis-sync-log.md o que mudou.
Depois: build, push branch jarvis-react-adaptado, redeploy Render, gate 401.
PromptHub removido dos projetos pelo Max em 29/12: qualquer menção bloqueia.
"""
import argparse, json, pathlib, sys, datetime

BASES = [pathlib.Path.home()/"workspace/jarvis-react-adaptado",
         pathlib.Path.home()/"workspace/jarvis-react-deploy/jarvis-react-adaptado"]
LOG = pathlib.Path.home()/"workspace/jarvis-sync-log.md"
REQUIRED = ["coletadoEm","fonte","receita","gta","ambientes","bloqueio","agenda","eventos","passos"]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--entrada", required=True)
    data = json.loads(pathlib.Path(ap.parse_args().entrada).read_text())
    missing = [k for k in REQUIRED if k not in data]
    if missing: sys.exit(f"faltam campos: {missing}")
    if "prompthub" in json.dumps(data, ensure_ascii=False).lower():
        sys.exit("PromptHub removido dos projetos (Max 29/12): menção bloqueada")
    old = None
    first = BASES[0]/"src/jarvis/sync-data.json"
    if first.exists(): old = json.loads(first.read_text())
    changed = [k for k in REQUIRED if not old or old.get(k) != data.get(k)]
    for base in BASES:
        p = base/"src/jarvis/sync-data.json"; p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n")
    stamp = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime("%Y-%m-%d %H:%M JST")
    line = f"- {stamp} · coleta {data['coletadoEm']} · fonte: {data['fonte']} · mudou: {', '.join(changed) or 'nada'}\n"
    with LOG.open("a") as f:
        if LOG.stat().st_size == 0: f.write("# Log de sincronização Caju <-> Jarvis web\n\n")
        f.write(line)
    print("sync ok:", line.strip())

if __name__ == "__main__": main()
