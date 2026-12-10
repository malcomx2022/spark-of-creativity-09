import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Clock, AlertTriangle, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { triageQuestions, type TriageResult } from '@/types/triage';
import { toast } from '@/hooks/use-toast';
import { api, errorMessage } from '@/lib/api';
import { useAuthUser } from '@/hooks/useAuthUser';
import { TriageHistory } from '@/components/TriageHistory';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { rememberReturnPath } from '@/lib/return-path';

/** Réponse de POST /triage : score calculé côté serveur, enregistré si l'utilisateur est connecté. */
interface TriageResponse extends TriageResult {
  id: string | null;
  maxScore: number;
  saved: boolean;
}

const formSchema = z.object({
  consciousness: z.string().min(1, 'Veuillez sélectionner une option'),
  breathing: z.string().min(1, 'Veuillez sélectionner une option'),
  'chest-pain': z.string().min(1, 'Veuillez sélectionner une option'),
  bleeding: z.string().min(1, 'Veuillez sélectionner une option'),
  'pain-level': z.string().min(1, 'Veuillez sélectionner une option'),
  symptoms: z.array(z.string()).default([])
});

type FormInput = z.input<typeof formSchema>;
type FormValues = z.output<typeof formSchema>;

/**
 * Document 15 §68 : hors connexion, les évaluations ne sont pas enregistrées (POST /triage, `saved: false`)
 * et l'historique restait vide. On l'indique et on propose la connexion, avec retour sur l'onglet Triage.
 */
function AnonymousHistoryNotice() {
  return (
    <p className="text-sm text-muted-foreground text-center">
      Évaluation non enregistrée hors connexion.{' '}
      <Link
        to={ROUTES.LOGIN_EMAIL}
        onClick={() => rememberReturnPath(`${ROUTES.DASHBOARD_PATIENT}?tab=triage`)}
        className="text-primary underline"
      >
        Se connecter
      </Link>{' '}
      pour conserver l'historique de vos évaluations.
    </p>
  );
}

export function TriageForm() {
  const { data: user } = useAuthUser();
  const isSignedIn = !!user?.id;
  const queryClient = useQueryClient();
  const [result, setResult] = useState<(TriageResult & { maxScore: number }) | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // symptoms a une valeur par défaut : facultatif en entrée, toujours présent en sortie.
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      consciousness: '',
      breathing: '',
      'chest-pain': '',
      bleeding: '',
      'pain-level': '',
      symptoms: []
    }
  });

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);

    try {
      // Score calculé côté serveur ; enregistré automatiquement si l'utilisateur est connecté
      const triageResult = await api.post<TriageResponse>('/triage', data);
      setResult({
        score: triageResult.score,
        urgencyLevel: triageResult.urgencyLevel,
        message: triageResult.message,
        recommendations: triageResult.recommendations,
        maxScore: triageResult.maxScore,
      });

      if (user?.id) {
        if (triageResult.saved) {
          queryClient.invalidateQueries({ queryKey: ['triage-history', user.id] });
        } else {
          console.error("Le triage n'a pas pu être enregistré dans l'historique");
        }
      }

      toast({
        title: 'Évaluation terminée',
        description: triageResult.message
      });
    } catch (error) {
      toast({
        title: 'Erreur',
        description: errorMessage(error, "Impossible de calculer le niveau d'urgence pour le moment."),
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getUrgencyIcon = (level: string) => {
    switch (level) {
      case 'immediate':
        return <AlertCircle className="h-8 w-8 text-destructive" />;
      case 'urgent':
        return <AlertTriangle className="h-8 w-8 text-orange-500" />;
      case 'semi-urgent':
        return <Clock className="h-8 w-8 text-yellow-500" />;
      default:
        return <CheckCircle2 className="h-8 w-8 text-green-500" />;
    }
  };

  const getUrgencyColor = (level: string) => {
    switch (level) {
      case 'immediate':
        return 'border-destructive bg-destructive/5';
      case 'urgent':
        return 'border-orange-500 bg-orange-500/5';
      case 'semi-urgent':
        return 'border-yellow-500 bg-yellow-500/5';
      default:
        return 'border-green-500 bg-green-500/5';
    }
  };

  if (result) {
    return (
      <Card className={`border-2 ${getUrgencyColor(result.urgencyLevel)}`}>
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            {getUrgencyIcon(result.urgencyLevel)}
          </div>
          <CardTitle as="h2" className="text-2xl">{result.message}</CardTitle>
          <CardDescription>Score de triage: {result.score}/{result.maxScore}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="font-semibold mb-3 text-lg">Recommandations:</h3>
            <ul className="space-y-2">
              {result.recommendations.map((rec, index) => (
                <li key={index} className="flex gap-2">
                  <CheckCircle2 className="h-5 w-5 mt-0.5 flex-shrink-0 text-primary" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
          
          <div className="flex gap-3 pt-4">
            <Button 
              onClick={() => {
                setResult(null);
                form.reset();
              }}
              variant="outline"
              className="flex-1"
            >
              Nouvelle évaluation
            </Button>
            {isSignedIn && (
              <Button 
                onClick={() => setShowHistory(true)}
                variant="secondary"
                className="flex-1"
              >
                Voir l'historique
              </Button>
            )}
            {result.urgencyLevel === 'immediate' && (
              // Document 15 §64 : SAMU-Bénin (112), comme l'en-tête et le pied de page ; le 15 est le SAMU français.
              <Button asChild variant="default" className="flex-1">
                <a href="tel:112">Appeler le 112</a>
              </Button>
            )}
          </div>
          {!isSignedIn && <div className="pt-4"><AnonymousHistoryNotice /></div>}
        </CardContent>

        {/* Document 15 §65 : sans cette fenêtre, « Voir l'historique » du résultat restait sans effet. */}
        <TriageHistory open={showHistory} onOpenChange={setShowHistory} />
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Évaluation d'urgence médicale</CardTitle>
        <CardDescription>
          Répondez aux questions suivantes pour évaluer le niveau d'urgence
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {triageQuestions.map((question) => (
              <FormField
                key={question.id}
                control={form.control}
                name={question.id as keyof FormValues}
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel className="text-base font-semibold">
                      {question.question}
                    </FormLabel>
                    <FormControl>
                      {question.type === 'radio' ? (
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value as string}
                          className="space-y-2"
                        >
                          {question.options.map((option) => (
                            <div key={option.value} className="flex items-center space-x-2">
                              <RadioGroupItem value={option.value} id={`${question.id}-${option.value}`} />
                              <label
                                htmlFor={`${question.id}-${option.value}`}
                                className="text-sm font-normal cursor-pointer"
                              >
                                {option.label}
                              </label>
                            </div>
                          ))}
                        </RadioGroup>
                      ) : (
                        <div className="space-y-2">
                          {question.options.map((option) => (
                            <div key={option.value} className="flex items-center space-x-2">
                              <Checkbox
                                id={`${question.id}-${option.value}`}
                                checked={(field.value as string[])?.includes(option.value)}
                                onCheckedChange={(checked) => {
                                  const currentValues = field.value as string[] || [];
                                  const newValues = checked
                                    ? [...currentValues, option.value]
                                    : currentValues.filter((v) => v !== option.value);
                                  field.onChange(newValues);
                                }}
                              />
                              <label
                                htmlFor={`${question.id}-${option.value}`}
                                className="text-sm font-normal cursor-pointer"
                              >
                                {option.label}
                              </label>
                            </div>
                          ))}
                        </div>
                      )}
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}

            <Button 
              type="submit" 
              className="w-full" 
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Analyse en cours...' : 'Calculer le niveau d\'urgence'}
            </Button>

            {isSignedIn ? (
              <Button 
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setShowHistory(true)}
              >
                <History className="h-4 w-4 mr-2" />
                Voir l'historique des évaluations
              </Button>
            ) : (
              <AnonymousHistoryNotice />
            )}
          </form>
        </Form>
      </CardContent>

      <TriageHistory open={showHistory} onOpenChange={setShowHistory} />
    </Card>
  );
}
