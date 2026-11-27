import { memo } from "react";
import type { DatasetTableGroup } from "@/lib/content";
import type { TablePreviewMessage } from "@/features/practice/sql-worker-protocol";

interface DatabaseBrowserProps {
  groups: DatasetTableGroup[];
  selectedTable: string | null;
  preview: TablePreviewMessage | null;
  loading: boolean;
  error: string | null;
  onSelectTable: (tableName: string) => void;
  mode?: "all" | "tables" | "details";
}

function displayValue(value: string | number | null) {
  return value === null ? "NULL" : String(value);
}

export const DatabaseBrowser = memo(function DatabaseBrowser({
  groups,
  selectedTable,
  preview,
  loading,
  error,
  onSelectTable,
  mode = "all",
}: DatabaseBrowserProps) {
  const tableCount = groups.reduce((count, group) => count + group.tables.length, 0);
  const browserId = mode === "all" ? "database-browser" : `database-browser-${mode}`;
  const titleId = `${browserId}-title`;

  return (
    <section className={`database-browser${mode !== "all" ? ` database-browser-mode-${mode}` : ""}`} id={browserId} aria-labelledby={titleId}>
      <div className="database-browser-heading">
        <div>
          <p className="eyebrow">{mode === "details" ? "Selected table" : "Browse the schema"}</p>
          <h3 id={titleId}>{mode === "details" ? (selectedTable ?? "Table details") : "Explore the tables."}</h3>
        </div>
        <span className="database-count">{mode === "details" ? `${preview?.schemaColumns.length ?? 0} columns` : tableCount ? `${groups.length} ${groups.length === 1 ? "group" : "groups"} · ${tableCount} ${tableCount === 1 ? "table" : "tables"}` : "No related tables"}</span>
      </div>

      <div className="database-browser-layout">
        {groups.length === 0 && mode !== "details" ? <p className="table-message">This question uses a self-contained query and does not read from the practice database.</p> : <>
        {mode !== "details" && <nav className="table-groups" aria-label="Practice database tables">
          {groups.map((group) => (
            <section className="table-group" key={group.id} aria-labelledby={`group-${group.id}`}>
              <h4 id={`group-${group.id}`}>{group.name}</h4>
              <div className="table-group-buttons">
                {group.tables.map((tableName) => <div className="table-entry" key={tableName}>
                  {(() => {
                    const isExpanded = selectedTable === tableName;
                    const disclosureId = `table-columns-${tableName.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
                    return <>
                  <button
                    aria-pressed={selectedTable === tableName}
                    aria-expanded={selectedTable === tableName}
                    aria-controls={disclosureId}
                    className="table-select"
                    onClick={() => onSelectTable(tableName)}
                    type="button"
                  >
                    <span className="table-icon" aria-hidden="true">▤</span>
                    <span>{tableName}</span>
                    {selectedTable === tableName && preview && <span className="table-entry-count">{preview.schemaColumns.length}</span>}
                    <span className={`table-chevron${isExpanded ? " is-expanded" : ""}`} aria-hidden="true">›</span>
                  </button>
                  <div id={disclosureId} className={`table-disclosure${isExpanded ? " is-open" : ""}`} aria-hidden={!isExpanded}>
                    <div className="table-disclosure-inner">
                    {isExpanded && (loading ? <p className="table-message table-nested-message">Loading columns…</p> : error ? <p className="table-message table-error table-nested-message">{error}</p> : preview ? (
                    <div className="schema-list table-nested-schema" aria-label={`${selectedTable} columns`}>
                      {preview.schemaColumns.map((column) => (
                        <div className="schema-column" key={column.name}>
                          <span className="schema-column-name">{column.name}</span>
                          <span className="schema-column-type">{column.type || "ANY"}</span>
                          <span className="schema-column-flags">
                            {column.primaryKey && <span>PK</span>}
                            {column.notNull && <span>NOT NULL</span>}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null)}
                    </div>
                  </div>
                    </>;
                  })()}
                </div>)}
              </div>
            </section>
          ))}
        </nav>}

        {mode !== "tables" && <section className="table-inspector" aria-label={`Sample rows from ${selectedTable ?? "selected table"}`} aria-live="polite">
          {selectedTable ? (
            <>
              {loading ? (
                <p className="table-message">Loading sample rows…</p>
              ) : error ? (
                <p className="table-message table-error">{error}</p>
              ) : preview ? (
                <>
                  <div className="sample-heading">
                    <span>Sample rows <strong className="sample-table-name">{selectedTable}</strong></span>
                    <span>{preview.sampleRows.length}{preview.truncated ? "+ shown" : " shown"}</span>
                  </div>
                  {preview.sampleRows.length ? (
                    <div className="result-table-wrap sample-table-wrap">
                      <table className="result-table">
                        <thead><tr>{preview.sampleColumns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead>
                        <tbody>
                          {preview.sampleRows.map((row, rowIndex) => (
                            <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{displayValue(value)}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="table-message">This table has no sample rows.</p>
                  )}
                </>
              ) : (
                <p className="table-message">Select a table to inspect its columns and sample rows.</p>
              )}
            </>
          ) : (
            <p className="table-message">{groups.length ? "Select a table in the Tables pane to view its details." : "This question does not reference a table in the practice database."}</p>
          )}
        </section>}
        </>}
      </div>
    </section>
  );
});
