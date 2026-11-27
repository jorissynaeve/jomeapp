// JomeApp: de Docker-build (backend/Dockerfile) voert zelf de tests, de typecheck en de web-build (PWA) uit
// en bakt het resultaat in de PocketBase-image. Een falende test laat dus de build falen en er wordt niets gedeployed.
// Zelfde patroon als de andere jobs; enkel `-p jomeapp` en `-f backend/...` omdat het compose-bestand in backend/ staat
// en het volume (pb_data) bij elke deploy hetzelfde moet blijven.
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    environment {
        COMPOSE = 'docker compose -p jomeapp -f backend/docker-compose.yml'
        // nginx draait in een container en bereikt de host via de Docker-brug; PocketBase wordt daar (en enkel daar) gepubliceerd.
        PB_BIND = '172.17.0.1'
    }

    stages {
        stage('Checkout') {
            steps {
                git branch: 'main',
                    url: 'https://github.com/jorissynaeve/jomeapp.git'
            }
        }

        stage('Docker Compose Build') {
            steps {
                echo 'Test, typecheck, web-build en image bouwen...'
                sh '$COMPOSE build'
            }
        }

        stage('Docker Compose Deploy') {
            steps {
                echo 'Container vervangen (de data staat in het volume pb_data en blijft behouden)...'
                // Geen `down`: `up -d` vervangt enkel wat veranderd is. NOOIT `down -v` (wist de database).
                sh '$COMPOSE up -d'
                sh '''
                    for i in $(seq 1 30); do
                      if docker exec jomeapp-pocketbase wget -q --spider http://127.0.0.1:8090/api/health; then
                        echo "jomeapp healthy"; exit 0
                      fi
                      sleep 2
                    done
                    echo "PocketBase werd niet healthy"; docker logs --tail 50 jomeapp-pocketbase; exit 1
                '''
            }
        }
    }

    post {
        always {
            // Oude, niet meer gebruikte image-lagen opruimen (de schijf is krap).
            sh 'docker image prune -f || true'
            echo 'Cleaning up workspaces...'
            cleanWs()
        }
        success {
            echo "Jenkins Pipeline completed successfully for build #${BUILD_NUMBER}!"
        }
        failure {
            echo 'Pipeline failed! Please check Jenkins console logs.'
        }
    }
}
