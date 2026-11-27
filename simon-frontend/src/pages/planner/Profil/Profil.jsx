import { UserRound } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import "./Profil.css";

export default function Profil() {
  const model = usePlannerWorkspace();
  return (
    <div className="planner-module-view planner-module-profile">

          <section className="planner-panel planner-profile-panel" id="profile">
            <div className="planner-panel-heading">
              <div>
                <h2>Profil</h2>
                <p>Informasi akun yang sedang digunakan</p>
              </div>
              <UserRound size={19} />
            </div>
            <dl className="planner-profile-details">
              <div><dt>Nama</dt><dd>{model.userName}</dd></div>
              <div><dt>Username</dt><dd>{model.session?.user?.username || "—"}</dd></div>
              <div><dt>Email</dt><dd>{model.session?.user?.email || "—"}</dd></div>
              <div><dt>Peran</dt><dd>Planner</dd></div>
            </dl>
          </section>
          
    </div>
  );
}
