import { Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CalendarDays } from "lucide-react";
import type { CalendarPost, CalendarPostStatus } from "@/lib/dataEngine/strategyEngine";

const STATUS_OPTIONS: CalendarPostStatus[] = ["planned", "scheduled", "posted", "skipped"];

interface CalendarViewProps {
  entries: CalendarPost[];
  onChange: (entries: CalendarPost[]) => void;
  onExportCsv: () => void;
  onExportExcel: () => void;
}

export function CalendarView({ entries, onChange, onExportCsv, onExportExcel }: CalendarViewProps) {
  function updateEntry(id: string, patch: Partial<CalendarPost>) {
    onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function removeEntry(id: string) {
    onChange(entries.filter((e) => e.id !== id));
  }

  function addBlankEntry() {
    const today = new Date().toISOString().slice(0, 10);
    onChange([
      ...entries,
      {
        id: `cal-manual-${Date.now()}`,
        date: today,
        time: "12:00",
        platform: "",
        category: "",
        goal: "",
        captionConcept: "",
        cta: "",
        status: "planned",
      },
    ]);
  }

  if (entries.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CalendarDays className="h-6 w-6" />
              </EmptyMedia>
              <EmptyTitle>No calendar yet</EmptyTitle>
              <EmptyDescription>Generate a content strategy first -- the calendar is built from it.</EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" size="sm" className="gap-2" onClick={addBlankEntry} data-testid="button-add-blank-calendar-entry">
              <Plus className="h-4 w-4" />
              Start a calendar from scratch
            </Button>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="text-base">Monthly content calendar</CardTitle>
            <CardDescription>Edit any field inline, then export when you're ready.</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={onExportCsv} data-testid="button-export-calendar-csv">
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={onExportExcel} data-testid="button-export-calendar-excel">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[120px]">Date</TableHead>
                <TableHead className="w-[90px]">Time</TableHead>
                <TableHead className="w-[110px]">Platform</TableHead>
                <TableHead className="w-[130px]">Category</TableHead>
                <TableHead className="w-[120px]">Goal</TableHead>
                <TableHead className="min-w-[220px]">Caption concept</TableHead>
                <TableHead className="w-[160px]">Call to action</TableHead>
                <TableHead className="w-[120px]">Status</TableHead>
                <TableHead className="w-[40px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry, i) => (
                <TableRow key={entry.id} data-testid={`row-calendar-entry-${i}`}>
                  <TableCell>
                    <Input
                      type="date"
                      value={entry.date}
                      onChange={(e) => updateEntry(entry.id, { date: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-date-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="time"
                      value={entry.time}
                      onChange={(e) => updateEntry(entry.id, { time: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-time-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.platform}
                      onChange={(e) => updateEntry(entry.id, { platform: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-platform-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.category}
                      onChange={(e) => updateEntry(entry.id, { category: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-category-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.goal}
                      onChange={(e) => updateEntry(entry.id, { goal: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-goal-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.captionConcept}
                      onChange={(e) => updateEntry(entry.id, { captionConcept: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-caption-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      value={entry.cta}
                      onChange={(e) => updateEntry(entry.id, { cta: e.target.value })}
                      className="h-8 text-xs"
                      data-testid={`input-calendar-cta-${i}`}
                    />
                  </TableCell>
                  <TableCell>
                    <Select value={entry.status} onValueChange={(v) => updateEntry(entry.id, { status: v as CalendarPostStatus })}>
                      <SelectTrigger className="h-8 text-xs" data-testid={`select-calendar-status-${i}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s.charAt(0).toUpperCase() + s.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => removeEntry(entry.id)}
                      data-testid={`button-remove-calendar-entry-${i}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button variant="outline" size="sm" className="gap-1.5 mt-3" onClick={addBlankEntry} data-testid="button-add-calendar-entry">
          <Plus className="h-3.5 w-3.5" />
          Add post
        </Button>
      </CardContent>
    </Card>
  );
}
