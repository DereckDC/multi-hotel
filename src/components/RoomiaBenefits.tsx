import { SelectPicker } from "./ui/SelectPicker";
import React, { useState } from "react";
import { supabase } from "../supabase";
import { Network } from "./Network";
const origin =
  import.meta.env.VITE_ROOMIA_CLUB_ORIGIN || "https://club.roomiapms.site";

export function HotelProgram({ w, act }: any) {
  const s = w.store;
  if (!w.owner)
    return (
      <a href={origin + "/?caja"} target="_blank" rel="noreferrer">
        Entrar a caja de Club ↗
      </a>
    );
  return (
    <form
      className="netBox"
      onSubmit={(event) => {
        event.preventDefault();
        const f = new FormData(event.currentTarget);
        act("save", {
          name: s.name,
          mode: f.get("mode"),
          base: "total",
          step: Math.round(Number(f.get("step")) * 100),
          rate: Number(f.get("rate")),
          goal: Number(f.get("goal")),
          prize: f.get("prize"),
          promo: s.promo,
          policy: "keep",
        });
      }}
    >
      <h3>Programa de hospedaje</h3>
      <label>
        Acumulación
        <SelectPicker label="Acumulación" name="mode" defaultValue={s.mode}>
          <option value="point">Un punto por cada tramo de consumo</option>
          <option value="stamp">Un sello por estadía desde el mínimo</option>
        </SelectPicker>
      </label>
      <label>
        Importe en USD
        <input
          name="step"
          type="number"
          min=".01"
          step=".01"
          required
          defaultValue={s.step / 100}
        />
      </label>
      <label>
        Puntos por tramo de consumo
        <input type="number" name="rate" min="1" required defaultValue={s.rate || 1}/>
      </label>
      <label>
        Meta
        <input
          name="goal"
          type="number"
          min="1"
          required
          defaultValue={s.goal}
        />
      </label>
      <label>
        Premio
        <input name="prize" maxLength={90} required defaultValue={s.prize} />
      </label>
      <button>Guardar y respetar el progreso actual</button>
    </form>
  );
}

export function RoomiaBenefits({
  staff = false,
  initiallyOpen = false,
  fixedHotel,
  reservation,
}: {
  staff?: boolean;
  initiallyOpen?: boolean;
  fixedHotel?: string;
  reservation?: string;
}) {
  const [open, set] = useState(initiallyOpen);
  async function request(payload: any) {
    if (origin !== "https://club.roomiapms.site")
      throw Error("Origen de Club no configurado");
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) throw Error("Inicia sesión en Roomia PMS");
    const res = await fetch(origin + "/network", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ ...payload, staff }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await res.json();
    if (!res.ok || j.error) throw Error(j.error || "Club no disponible");
    return j.data;
  }
  if (reservation && !staff) {
    return <Network guestView origin={origin} reservation={reservation} request={request} fixedHotel={fixedHotel}/>;
  }
  return (
    <details open={open}
      className="p-4 rounded-2xl bg-white border border-neutral-200"
      onToggle={(e) => set(e.currentTarget.open)}
    >
      <summary className="font-semibold cursor-pointer">
        Roomia Club ·{" "}
        {staff ? "Programa del establecimiento" : "Cuentas vinculadas"}
      </summary>
      {open && (
        <Network
          guestView={!staff}
          origin={origin}
          reservation={reservation}
          request={request}
          fixedHotel={fixedHotel}
          Business={staff && !fixedHotel ? HotelProgram : null}
        />
      )}
    </details>
  );
}
