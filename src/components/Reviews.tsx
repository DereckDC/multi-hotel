import { MapsReviews } from "./MapsReviews";
import React, { useRef, useState } from "react";
import { Star, X } from "lucide-react";
import "./reviews.css";
export function Dialog({ label, children, trigger, style }: any) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      {trigger(() => ref.current?.showModal())}
      <dialog
        ref={ref}
        className="clubDialog"
        aria-label={label}
        style={style}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div>
          <button
            type="button"
            className="closeReview"
            onClick={() => ref.current?.close()}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
export function Reviews({ data, save, visit, name, shop }: any) {
  const [open, set] = useState(false),
    [stars, S] = useState(data?.mine?.stars || 0);
  if (!data) return null;
  return (
    <div className="reviewStrip">
      <Dialog
        label="Reseñas"
        trigger={(show: any) => (
          <button type="button" className="reviewLink" onClick={show}>
            <Star size={16} fill="currentColor" />
            {data.n
              ? Number(data.average).toFixed(1) +
                " · " +
                data.n +
                (data.n === 1 ? " reseña" : " reseñas")
              : "Sin reseñas"}
          </button>
        )}
      >
        <h3>Reseñas {name ? "· " + name : ""}</h3>
        <p>
          {data.n
            ? Number(data.average).toFixed(1) +
              " de 5 · " +
              data.n +
              " valoraciones"
            : "Todavía no hay reseñas."}
        </p>
        <MapsReviews id={shop}/>
        {data.entries.map((v: any) => (
          <article key={v.alias} className="reviewItem">
            <b>@{v.alias}</b> ·{" "}
            <span>
              {"★".repeat(v.stars)}
              {"☆".repeat(5 - v.stars)}
            </span>
            <p>{v.body}</p>
            <small>
              {v.source} · {new Date(v.updated).toLocaleDateString("es-EC")}
            </small>
          </article>
        ))}
        {data.n > data.entries.length && (
          <p>Se muestran las 15 más recientes.</p>
        )}
      </Dialog>
      {visit && (
        <button
          className="reviewLink"
          type="button"
          onClick={async () => {
            if (await visit()) set(true);
          }}
        >
          Estoy aquí
        </button>
      )}
      {save && (data.source || data.mine) && (
        <button
          className="reviewLink"
          type="button"
          aria-expanded={open}
          onClick={() => {
            S(data.mine?.stars || 0);
            set(!open);
          }}
        >
          {open ? "Cerrar" : data.mine ? "Editar mi reseña" : "Dejar reseña"}
        </button>
      )}
      {open && save && (
        <form
          className="reviewForm"
          onSubmit={async (e) => {
            e.preventDefault();
            const body = new FormData(e.currentTarget).get("body");
            if (await save({ body, stars })) set(false);
          }}
        >
          {data.source && (
            <>
              <b>¿Cómo fue tu experiencia?</b>
              <div className="starLine">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-label={n + " de 5 estrellas"}
                    aria-pressed={n === stars}
                    onClick={() => S(n)}
                  >
                    <Star size={24} fill={n <= stars ? "#f8b43f" : "none"} />
                  </button>
                ))}
              </div>
              <textarea
                name="body"
                defaultValue={data.mine?.body || ""}
                aria-label="Comentario opcional"
                maxLength={500}
                rows={3}
                placeholder="Comparte tu experiencia (opcional)"
              />
              <p>
                {data.source} · Tu valoración será pública con tu nick. Evita
                incluir datos personales.
              </p>
              <button disabled={!stars} className="primary">
                Publicar reseña
              </button>
            </>
          )}
          {data.mine && (
            <button
              type="button"
              className="reviewLink"
              onClick={async () => {
                if (
                  confirm("¿Eliminar tu reseña?") &&
                  (await save({ remove: true }))
                ) {
                  S(0);
                  set(false);
                }
              }}
            >
              Eliminar mi reseña
            </button>
          )}
        </form>
      )}
    </div>
  );
}
